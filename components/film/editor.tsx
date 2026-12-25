'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { Reorder, useDragControls } from 'motion/react';
import {
  ArrowDown, ArrowLeft, ArrowUp, Check, Clapperboard, Copy, GripVertical, ImagePlus, Loader2, MoreHorizontal, Music, Pencil, Plus, Scissors, Settings2, Sparkles, Trash2, UserRound, Wand2, X,
} from 'lucide-react';
import { toast } from 'sonner';
import { Link, useRouter } from '@/i18n/navigation';
import { useFeature } from '@/lib/api/catalog';
import { saveHandoff } from '@/lib/editor/handoff';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/card';
import { Credits } from '@/components/ui/spark';
import { Avatar } from '@/components/ui/avatar';
import { Select } from '@/components/ui/controls';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger, Popover, PopoverContent, PopoverTrigger } from '@/components/ui/menu';
import { OptionChips } from '@/components/studio/pickers';
import { PromptBox } from '@/components/studio/prompt-box';
import { MediaPickerPopover } from '@/components/studio/reference-uploader';
import { GenerateButton, type GenerateState } from '@/components/studio/generate-button';
import { StatusLine } from '@/components/studio/result-card';
import { ApiClientError } from '@/lib/api/client';
import { useCostPreview, useCreateGeneration, useGenerations, useMe } from '@/lib/api/hooks';
import { useUi } from '@/lib/stores/ui';
import { planFeature } from '@/config/plans';
import { models } from '@/lib/catalog/models';
import { cn } from '@/lib/utils';
import type { Character, Generation } from '@/lib/types';
import { useLockedResolutions, useServerQuote, useServerQuoteSum } from '@/components/mstudio/api';
import { useFilm, useFilmCharacters, useSaveFilm } from './api';
import { SequencePlayer, clipAt, type SeqClip } from './sequence-player';
import { FilmTimeline, type TimelineClip } from './timeline';
import { FilmExportDialog } from './export-dialog';
import { CAMERA_MOVES, FILM_ASPECTS, FILM_RESOLUTIONS, SHOT_DURATIONS, allShots, filmDuration, shotParams, type CameraMove, type FilmData, type FilmProject, type Scene, type Shot } from './types';

const uid = (p: string) => `${p}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const isActive = (g?: Generation) => !!g && (g.status === 'queued' || g.status === 'running');
const VIDEO_MODELS = models.filter((m) => m.kind === 'video' && !m.comingSoon && m.slug !== 'wan-animate').map((m) => m.slug);
/** the resolutions a model really makes (Kling 2.5 Turbo Pro: 1080p only), in the film's order */
const resOf = (model: string): FilmData['settings']['resolution'][] => {
  const r: string[] = models.find((m) => m.slug === model)?.resolutions ?? [];
  const ok = FILM_RESOLUTIONS.filter((x) => !r.length || r.includes(x));
  return ok.length ? ok : [...FILM_RESOLUTIONS];
};
/** settings with a resolution the chosen model supports (an older project may hold one it does not: it was priced at 400) */
const fitSettings = (f: FilmData['settings']): FilmData['settings'] => {
  const ok = resOf(f.model);
  return ok.includes(f.resolution) ? f : { ...f, resolution: ok[0] };
};
const keyframeParams = (aspect: string) => ({ model: 'flux-schnell', resolution: '1K', aspectRatio: aspect, numImages: 1 });

export function FilmEditor({ id }: { id: string }) {
  const t = useTranslations('film');
  const q = useFilm(id);
  if (q.isLoading) return <div className="space-y-3 p-4"><Skeleton className="h-12 rounded-md" /><div className="grid gap-3 lg:grid-cols-[340px_1fr_340px]"><Skeleton className="h-[60vh] rounded-lg" /><Skeleton className="h-[60vh] rounded-lg" /><Skeleton className="h-[60vh] rounded-lg" /></div></div>;
  if (!q.data) return <div className="p-10 text-center t-body text-text-muted">{t('errors.notFound')}</div>;
  return <Editor project={q.data} />;
}

function Editor({ project }: { project: FilmProject }) {
  const t = useTranslations('film');
  const { data: me } = useMe();
  const openModal = useUi((s) => s.openModal);
  const save = useSaveFilm(project.id);
  const create = useCreateGeneration();
  const chars = useFilmCharacters();
  const [data, setData] = React.useState<Pick<FilmData, 'scenes' | 'settings'>>({ scenes: project.data.scenes, settings: fitSettings(project.data.settings) });
  const [name, setName] = React.useState(project.name);
  const [editingName, setEditingName] = React.useState(false);
  const [selected, setSelected] = React.useState<string | null>(project.data.scenes[0]?.shots[0]?.id ?? null);
  const [time, setTime] = React.useState(0);
  const [playing, setPlaying] = React.useState(false);
  const [exportOpen, setExportOpen] = React.useState(false);
  const [queue, setQueue] = React.useState<string[]>([]);
  const [tick, setTick] = React.useState(0);
  const submitting = React.useRef(false);
  const allowed = me ? Boolean(planFeature(me.plan, 'filmStudio')) : true;
  // idea → storyboard → shots → sound → editor (flag film.storyboard)
  const stepsOn = useFeature('film.storyboard');
  const router = useRouter();

  // ---------------------------------------------------------------- autosave (debounced)
  const first = React.useRef(true);
  React.useEffect(() => {
    if (first.current) { first.current = false; return; }
    const h = setTimeout(() => save.mutate({ scenes: data.scenes, settings: data.settings }), 600);
    return () => clearTimeout(h);
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------------------------------------------------------------- generations of this film
  const gens = useGenerations({ projectId: project.id, limit: 200 });
  const byId = React.useMemo(() => new Map((gens.data?.items ?? []).map((g) => [g.id, g])), [gens.data]);
  const shots = allShots(data as FilmData);

  const mutateScenes = React.useCallback((fn: (s: Scene[]) => Scene[]) => setData((d) => ({ ...d, scenes: fn(d.scenes) })), []);
  const updateShot = React.useCallback((sid: string, patch: Partial<Shot>) => mutateScenes((sc) => sc.map((s) => ({ ...s, shots: s.shots.map((x) => (x.id === sid ? { ...x, ...patch } : x)) }))), [mutateScenes]);

  // keyframe image jobs → write the image into the shot once done
  React.useEffect(() => {
    for (const s of shots) {
      if (!s.keyframeGenId) continue;
      const g = byId.get(s.keyframeGenId);
      if (g?.status === 'succeeded' && g.outputs[0]) updateShot(s.id, { keyframe: g.outputs[0].url, keyframeGenId: null, keyframeAsset: null });
      else if (g && (g.status === 'failed' || g.status === 'canceled')) { updateShot(s.id, { keyframeGenId: null }); toast.error(t('toast.keyframeFailed', { n: g.cost })); }
    }
  }, [byId]); // eslint-disable-line react-hooks/exhaustive-deps

  const shotPrompt = (s: Shot) => {
    const parts = [s.prompt.trim()];
    if (s.camera.length) parts.push(`${t('inspector.camera')}: ${s.camera.map((c) => t(`camera.${c}`)).join(', ')}`);
    if (s.characters.length) parts.push(`${t('inspector.characters')}: ${s.characters.map((h) => `@${h}`).join(' ')}`);
    return parts.join('\n');
  };

  /** Submit one shot. Returns 'ok' | 'retry' (parallel limit) | 'stop'. */
  const generateShot = async (shotId: string, quiet = false): Promise<'ok' | 'retry' | 'stop'> => {
    const s = allShots(data as FilmData).find((x) => x.id === shotId);
    if (!s || !s.prompt.trim()) return 'stop';
    if (!allowed) { openModal('upgrade', { reason: 'filmStudio' }); return 'stop'; }
    try {
      const g = await create.mutateAsync({ tool: 'film.shot', prompt: shotPrompt(s), params: { ...shotParams(s, data.settings), aspectRatio: data.settings.aspectRatio }, inputs: s.keyframe ? [{ kind: 'image', url: s.keyframeAsset ? `asset:${s.keyframeAsset}` : s.keyframe, label: 'keyframe' }] : undefined, projectId: project.id });
      updateShot(s.id, { genId: g.id });
      if (!quiet) toast.success(t('toast.shotStarted'));
      return 'ok';
    } catch (e) {
      if (e instanceof ApiClientError && e.code === 'concurrency_limit') { if (!quiet) toast.warning(t('toast.concurrency')); return 'retry'; }
      if (e instanceof ApiClientError && e.code === 'film_locked') { toast.info(t('errors.locked')); return 'stop'; }
      if (!(e instanceof ApiClientError && (e.code === 'insufficient_credits' || e.code === 'resolution_locked'))) toast.error(e instanceof ApiClientError ? e.message : t('errors.generic'));
      return 'stop';
    }
  };

  // "Generate all": client-side queue that respects the plan's parallel limit
  React.useEffect(() => {
    if (!queue.length || submitting.current) return;
    const activeCount = (gens.data?.items ?? []).filter(isActive).length;
    if (activeCount >= (me?.plan.concurrency ?? 1)) return;
    submitting.current = true;
    generateShot(queue[0], true).then((r) => {
      submitting.current = false;
      if (r === 'retry') { setTimeout(() => setTick((x) => x + 1), 2000); return; }
      if (r === 'stop') { setQueue([]); return; }
      setQueue((qq) => qq.slice(1));
    });
  }, [queue, gens.data, tick, me?.plan.concurrency]); // eslint-disable-line react-hooks/exhaustive-deps

  const pending = shots.filter((s) => s.prompt.trim() && !(s.genId && (byId.get(s.genId)?.status === 'succeeded' || isActive(byId.get(s.genId)))) && !queue.includes(s.id));
  const sum = useServerQuoteSum('film.shot', pending.map((s) => shotParams(s, data.settings)));
  const generateAll = () => {
    if (!allowed) return openModal('upgrade', { reason: 'filmStudio' });
    if (!pending.length) return toast.info(t('toast.nothingToGenerate'));
    if (me && me.wallet.balance < sum.total) return openModal('topup', { needed: sum.total, balance: me.wallet.balance });
    setQueue((qq) => [...qq, ...pending.map((s) => s.id)]);
    toast.success(t('toast.allQueued', { n: pending.length }));
  };

  // ---------------------------------------------------------------- player / timeline clips
  const clips: SeqClip[] = [];
  const tclips: TimelineClip[] = [];
  data.scenes.forEach((sc, si) => sc.shots.forEach((s, k) => {
    const g = s.genId ? byId.get(s.genId) : undefined;
    const done = g?.status === 'succeeded' ? g.outputs[0] : undefined;
    const label = `${si + 1}.${k + 1}`;
    clips.push({ id: s.id, duration: s.duration, video: done?.url, poster: done?.thumbUrl ?? s.keyframe, seed: s.id, label });
    tclips.push({ id: s.id, label, duration: s.duration, sceneIndex: si, thumb: done?.thumbUrl ?? s.keyframe, status: done ? 'done' : isActive(g) || queue.includes(s.id) ? 'active' : g && (g.status === 'failed' || g.status === 'canceled') ? 'failed' : 'none', progress: g?.progress });
  }));
  const startOf = (sid: string) => { let acc = 0; for (const c of clips) { if (c.id === sid) return acc; acc += c.duration; } return 0; };
  const select = (sid: string) => { setSelected(sid); setPlaying(false); setTime(startOf(sid) + 0.01); };
  const playingIdx = clipAt(clips, time).index;
  React.useEffect(() => { if (playing && clips[playingIdx]) setSelected(clips[playingIdx].id); }, [playingIdx, playing]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------------------------------------------------------------- structure ops
  const newShot = (): Shot => ({ id: uid('sht'), prompt: '', keyframe: null, camera: ['static'], duration: 5, characters: [] });
  const addShot = (sceneId: string) => { const s = newShot(); mutateScenes((sc) => sc.map((x) => (x.id === sceneId ? { ...x, shots: [...x.shots, s] } : x))); setSelected(s.id); };
  const duplicateShot = (sid: string) => mutateScenes((sc) => sc.map((x) => {
    const i = x.shots.findIndex((s) => s.id === sid);
    if (i < 0) return x;
    const copy: Shot = { ...x.shots[i], id: uid('sht'), genId: null, keyframeGenId: null };
    const shots2 = [...x.shots]; shots2.splice(i + 1, 0, copy);
    return { ...x, shots: shots2 };
  }));
  const deleteShot = (sid: string) => { mutateScenes((sc) => sc.map((x) => ({ ...x, shots: x.shots.filter((s) => s.id !== sid) }))); if (selected === sid) setSelected(null); setQueue((qq) => qq.filter((x) => x !== sid)); };
  const moveShot = (sid: string, dir: -1 | 1) => mutateScenes((sc) => {
    const next = sc.map((x) => ({ ...x, shots: [...x.shots] }));
    const si = next.findIndex((x) => x.shots.some((s) => s.id === sid));
    const i = next[si].shots.findIndex((s) => s.id === sid);
    const [s] = next[si].shots.splice(i, 1);
    const j = i + dir;
    if (j >= 0 && j <= next[si].shots.length) next[si].shots.splice(j, 0, s);
    else if (dir === -1 && si > 0) next[si - 1].shots.push(s);
    else if (dir === 1 && si < next.length - 1) next[si + 1].shots.unshift(s);
    else next[si].shots.splice(i, 0, s);
    return next;
  });
  const addScene = () => mutateScenes((sc) => [...sc, { id: uid('scn'), title: t('storyboard.sceneN', { n: sc.length + 1 }), shots: [newShot()] }]);
  const moveScene = (id: string, dir: -1 | 1) => mutateScenes((sc) => { const i = sc.findIndex((x) => x.id === id); const j = i + dir; if (j < 0 || j >= sc.length) return sc; const n = [...sc]; [n[i], n[j]] = [n[j], n[i]]; return n; });
  const [delScene, setDelScene] = React.useState<string | null>(null);

  const sel = shots.find((s) => s.id === selected) ?? null;
  const total = filmDuration(data as FilmData);
  const readyShots = shots.filter((s) => s.genId && byId.get(s.genId)?.status === 'succeeded').length;
  // same character in every shot (the face stays the same across the film)
  const charAll = shots.length > 0 && shots.every((s) => s.characters.length === 1 && s.characters[0] === shots[0].characters[0]) ? shots[0].characters[0] ?? '' : '';
  const setCharAll = (id: string) => { mutateScenes((sc) => sc.map((x) => ({ ...x, shots: x.shots.map((s) => ({ ...s, characters: id ? [id] : [] })) }))); toast.success(id ? t('steps.charApplied') : t('steps.charCleared')); };
  // finished shots, in storyboard order → the video editor (this tab only)
  const openInEditor = () => {
    const done = shots.flatMap((s) => { const g = s.genId ? byId.get(s.genId) : undefined; const o = g?.status === 'succeeded' ? g.outputs[0] : undefined; return o ? [{ id: s.id, url: o.url, thumbUrl: o.thumbUrl, durationSec: o.durationSec ?? s.duration, name: `${project.name} · ${s.id.slice(-4)}` }] : []; });
    if (!done.length) return toast.info(t('steps.noneReady'));
    saveHandoff(done);
    router.push('/app/editor?from=film');
  };
  const rename = () => { setEditingName(false); const n = name.trim(); if (n && n !== project.name) save.mutate({ name: n }); else setName(project.name); };

  return (
    <div className="flex min-h-[calc(100dvh-56px)] flex-col">
      {/* top bar */}
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2 sm:px-4">
        <Button asChild variant="ghost" size="icon"><Link href="/app/film" aria-label={t('editor.back')}><ArrowLeft className="rtl:-scale-x-100" /></Link></Button>
        {editingName ? (
          <form onSubmit={(e) => { e.preventDefault(); rename(); }} className="min-w-0 flex-1"><Input autoFocus value={name} onChange={(e) => setName(e.target.value.slice(0, 80))} onBlur={rename} aria-label={t('editor.name')} className="h-9 max-w-sm" /></form>
        ) : (
          <button type="button" onClick={() => setEditingName(true)} className="group flex min-w-0 flex-1 items-center gap-2 text-start" aria-label={t('editor.rename')}>
            <h1 className="truncate text-[17px] font-semibold">{name}</h1><Pencil className="size-3.5 shrink-0 text-text-muted opacity-0 group-hover:opacity-100" />
          </button>
        )}
        <span className="t-caption text-text-muted" aria-live="polite" data-testid="film-save-state">{save.isPending ? t('editor.saving') : save.isError ? t('editor.saveError') : save.isSuccess ? t('editor.saved') : ''}</span>
        <span className="hidden font-mono text-[12px] text-text-muted sm:inline" dir="ltr">{shots.length} · {total}s</span>
        <FilmSettings value={data.settings} onChange={(settings) => setData((d) => ({ ...d, settings: fitSettings(settings) }))} />
        <Button variant="secondary" size="sm" onClick={generateAll} disabled={sum.loading} data-testid="generate-all">
          <Sparkles />{t('editor.generateAll')}
          {pending.length > 0 && <Credits value={sum.total} className="text-ember-ink" />}
        </Button>
        {stepsOn ? (
          <Button variant="secondary" size="sm" onClick={openInEditor} data-testid="film-to-editor"><Scissors />{t('steps.toEditor')}</Button>
        ) : (
          <Button variant="secondary" size="sm" onClick={() => setExportOpen(true)} data-testid="export-film"><Clapperboard />{t('editor.export')}</Button>
        )}
      </div>
      {stepsOn && (
        <ol className="flex gap-2 overflow-x-auto border-b border-line bg-surface-1 px-3 py-2 sm:px-4" aria-label={t('steps.label')} data-testid="film-steps">
          <Step n={1} done={shots.some((s) => s.prompt.trim())} title={t('steps.story')} body={t('steps.storyBody', { n: shots.length })} />
          <Step n={2} done={shots.length > 0 && shots.every((s) => s.characters.length > 0)} title={t('steps.character')} body={chars.data?.length ? undefined : t('steps.characterNone')}>
            {chars.data?.length ? (
              <Select value={charAll || 'none'} onValueChange={(v) => setCharAll(v === 'none' ? '' : v)} ariaLabel={t('steps.characterAll')} className="h-9 min-w-[150px]"
                options={[{ value: 'none', label: charAll ? t('steps.noCharacter') : t('steps.characterAll') }, ...chars.data.map((c) => ({ value: c.id, label: c.name }))]} />
            ) : <Link href="/app/characters" className="t-caption font-medium underline underline-offset-2">{t('steps.makeCharacter')}</Link>}
          </Step>
          <Step n={3} done={readyShots > 0 && readyShots === shots.length} title={t('steps.shots')} body={t('steps.shotsBody', { done: readyShots, n: shots.length })} />
          <Step n={4} title={t('steps.sound')} body={t('steps.soundBody')}>
            <Button asChild variant="ghost" size="sm"><Link href="/app/audio?tab=music"><Music />{t('steps.music')}</Link></Button>
            <Button asChild variant="ghost" size="sm"><Link href="/app/audio"><UserRound />{t('steps.voice')}</Link></Button>
          </Step>
          <Step n={5} title={t('steps.editor')} body={t('steps.editorBody')}>
            <Button variant="secondary" size="sm" onClick={openInEditor} disabled={!readyShots}><Scissors />{t('steps.toEditor')}</Button>
          </Step>
        </ol>
      )}
      {!allowed && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-1 px-4 py-2 t-caption text-text-muted">
          <span>{t('editor.gated')}</span>
          <Button variant="secondary" size="sm" onClick={() => openModal('upgrade', { reason: 'filmStudio' })}>{t('editor.upgrade')}</Button>
        </div>
      )}
      {queue.length > 0 && (
        <div className="flex items-center justify-between gap-2 border-b border-line bg-surface-1 px-4 py-2 t-caption" aria-live="polite" data-testid="queue-banner">
          <span className="inline-flex items-center gap-2"><Loader2 className="size-3.5 animate-spin" />{t('editor.queued', { n: queue.length })}</span>
          <button type="button" className="text-text-muted underline-offset-2 hover:text-text hover:underline" onClick={() => setQueue([])}>{t('editor.stopQueue')}</button>
        </div>
      )}

      <div className="grid min-h-0 flex-1 gap-3 p-3 lg:grid-cols-[320px_minmax(0,1fr)] xl:grid-cols-[320px_minmax(0,1fr)_340px] xl:p-4">
        {/* preview + timeline */}
        <section className="order-1 min-w-0 space-y-3 lg:order-none lg:col-start-2 lg:row-start-1" aria-label={t('editor.preview')}>
          <SequencePlayer clips={clips} time={time} onTime={setTime} playing={playing} onPlayingChange={setPlaying} aspect={data.settings.aspectRatio} testId="film-player" />
          <p className="t-caption text-text-muted">{t('editor.previewNote')}</p>
          <FilmTimeline clips={tclips} time={time} onSeek={(x) => { setPlaying(false); setTime(x); }} selected={selected} onSelect={select} />
        </section>

        {/* storyboard */}
        <section className="order-2 min-w-0 lg:order-none lg:col-start-1 lg:row-span-2 lg:row-start-1 xl:row-span-1" aria-label={t('storyboard.title')}>
          <div className="rounded-lg border border-line bg-surface-1 p-3 lg:max-h-[calc(100dvh-56px-58px-32px)] lg:overflow-y-auto" data-testid="storyboard">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="t-label">{t('storyboard.title')}</h2>
              <Button variant="ghost" size="sm" onClick={addScene} disabled={data.scenes.length >= 20} data-testid="add-scene"><Plus />{t('storyboard.addScene')}</Button>
            </div>
            <div className="space-y-4">
              {data.scenes.map((sc, si) => (
                <div key={sc.id} className="rounded-md bg-surface-2 p-2" data-testid="scene">
                  <div className="mb-2 flex items-center gap-1">
                    <span className="font-mono text-[11px] text-text-muted">{si + 1}</span>
                    <Input value={sc.title} onChange={(e) => mutateScenes((s) => s.map((x) => (x.id === sc.id ? { ...x, title: e.target.value.slice(0, 120) } : x)))} aria-label={t('storyboard.sceneTitle')} className="h-8 min-w-0 flex-1 border-transparent bg-transparent px-1.5 t-label focus:bg-surface-1" />
                    <Menu>
                      <MenuTrigger className="grid size-8 place-items-center rounded-sm text-text-muted hover:bg-surface-3 hover:text-text" aria-label={t('storyboard.sceneMenu')}><MoreHorizontal className="size-4" /></MenuTrigger>
                      <MenuContent>
                        <MenuItem onSelect={() => addShot(sc.id)}><Plus />{t('storyboard.addShot')}</MenuItem>
                        <MenuItem disabled={si === 0} onSelect={() => moveScene(sc.id, -1)}><ArrowUp />{t('storyboard.moveUp')}</MenuItem>
                        <MenuItem disabled={si === data.scenes.length - 1} onSelect={() => moveScene(sc.id, 1)}><ArrowDown />{t('storyboard.moveDown')}</MenuItem>
                        <MenuSeparator />
                        <MenuItem disabled={data.scenes.length <= 1} className="text-danger" onSelect={() => setDelScene(sc.id)}><Trash2 className="!text-danger" />{t('storyboard.deleteScene')}</MenuItem>
                      </MenuContent>
                    </Menu>
                  </div>
                  <Reorder.Group as="ol" axis="y" values={sc.shots} onReorder={(next: Shot[]) => mutateScenes((s) => s.map((x) => (x.id === sc.id ? { ...x, shots: next } : x)))} className="space-y-1.5">
                    {sc.shots.map((s, k) => (
                      <ShotRow key={s.id} shot={s} label={`${si + 1}.${k + 1}`} gen={s.genId ? byId.get(s.genId) : undefined} queued={queue.includes(s.id)} selected={selected === s.id}
                        onSelect={() => select(s.id)} onDuplicate={() => duplicateShot(s.id)} onDelete={() => deleteShot(s.id)} onMove={(d) => moveShot(s.id, d)} />
                    ))}
                  </Reorder.Group>
                  <button type="button" onClick={() => addShot(sc.id)} className="mt-1.5 flex h-10 w-full items-center justify-center gap-1.5 rounded-sm border border-dashed border-line t-caption text-text-muted hover:bg-surface-3 hover:text-text" data-testid="add-shot">
                    <Plus className="size-3.5" />{t('storyboard.addShot')}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* inspector */}
        <section className="order-3 min-w-0 lg:order-none lg:col-start-2 lg:row-start-2 xl:col-start-3 xl:row-start-1" aria-label={t('inspector.title')}>
          {sel ? (
            <ShotInspector key={sel.id} shot={sel} label={tclips.find((c) => c.id === sel.id)?.label ?? ''} settings={data.settings} gen={sel.genId ? byId.get(sel.genId) : undefined}
              keyframeGen={sel.keyframeGenId ? byId.get(sel.keyframeGenId) : undefined} chars={chars.data ?? []} allowed={allowed} queued={queue.includes(sel.id)}
              onChange={(p) => updateShot(sel.id, p)} onGenerate={() => generateShot(sel.id)} projectId={project.id} />
          ) : (
            <div className="rounded-lg border border-dashed border-line p-6 text-center t-body text-text-muted">{t('inspector.none')}</div>
          )}
        </section>
      </div>

      <FilmExportDialog open={exportOpen} onOpenChange={setExportOpen} project={project} readyShots={readyShots} totalShots={shots.length} />
      <ConfirmDialog open={!!delScene} onOpenChange={(v) => !v && setDelScene(null)} title={t('storyboard.deleteSceneTitle')} description={t('storyboard.deleteSceneBody')}
        confirmLabel={t('storyboard.deleteScene')} cancelLabel={t('editor.cancel')} danger onConfirm={() => { mutateScenes((sc) => sc.filter((x) => x.id !== delScene)); setDelScene(null); }} />
    </div>
  );
}

function ShotRow({ shot, label, gen, queued, selected, onSelect, onDuplicate, onDelete, onMove }: {
  shot: Shot; label: string; gen?: Generation; queued: boolean; selected: boolean; onSelect: () => void; onDuplicate: () => void; onDelete: () => void; onMove: (d: -1 | 1) => void;
}) {
  const t = useTranslations('film');
  const controls = useDragControls();
  const thumb = gen?.status === 'succeeded' ? gen.outputs[0]?.thumbUrl : shot.keyframe;
  return (
    <Reorder.Item as="li" value={shot} dragListener={false} dragControls={controls} className="relative" data-testid="shot-row">
      <div className={cn('flex items-center gap-1.5 rounded-sm border bg-surface-1 p-1.5', selected ? 'border-text' : 'border-transparent')}>
        <button type="button" onPointerDown={(e) => controls.start(e)} className="grid h-10 w-6 shrink-0 cursor-grab touch-none place-items-center text-text-muted active:cursor-grabbing" aria-label={t('storyboard.drag')}>
          <GripVertical className="size-4" />
        </button>
        <button type="button" onClick={onSelect} className="flex min-w-0 flex-1 items-center gap-2 text-start" aria-label={t('storyboard.selectShot', { label })} aria-current={selected || undefined}>
          <span className="relative aspect-video w-16 shrink-0 overflow-hidden rounded-[6px] bg-surface-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {thumb ? <img src={thumb} alt="" className="size-full object-cover" /> : <ImagePlus className="m-auto mt-2 size-4 text-text-muted" />}
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-1.5"><span className="font-mono text-[11px] text-text-muted">{label}</span><span className="font-mono text-[11px] text-text-muted" dir="ltr">{shot.duration}s</span>
              {gen?.status === 'succeeded' && <Badge variant="neutral">{t('status.ready')}</Badge>}
              {(isActive(gen) || queued) && <Loader2 className="size-3 animate-spin text-text-muted" />}
            </span>
            <span className="block truncate t-caption text-text">{shot.prompt || t('storyboard.emptyShot')}</span>
          </span>
        </button>
        <Menu>
          <MenuTrigger className="grid size-8 shrink-0 place-items-center rounded-sm text-text-muted hover:bg-surface-3 hover:text-text" aria-label={t('storyboard.shotMenu')} data-testid="shot-menu"><MoreHorizontal className="size-4" /></MenuTrigger>
          <MenuContent>
            <MenuItem onSelect={() => onMove(-1)}><ArrowUp />{t('storyboard.moveUp')}</MenuItem>
            <MenuItem onSelect={() => onMove(1)}><ArrowDown />{t('storyboard.moveDown')}</MenuItem>
            <MenuItem onSelect={onDuplicate} data-testid="shot-duplicate"><Copy />{t('storyboard.duplicate')}</MenuItem>
            <MenuSeparator />
            <MenuItem onSelect={onDelete} className="text-danger" data-testid="shot-delete"><Trash2 className="!text-danger" />{t('storyboard.deleteShot')}</MenuItem>
          </MenuContent>
        </Menu>
      </div>
    </Reorder.Item>
  );
}

function Step({ n, title, body, done, children }: { n: number; title: string; body?: string; done?: boolean; children?: React.ReactNode }) {
  return (
    <li className="flex min-w-[210px] shrink-0 items-start gap-2.5 rounded-md border border-line bg-surface-2/40 px-3 py-2">
      <span className={cn('mt-0.5 grid size-6 shrink-0 place-items-center rounded-full text-[12px] font-semibold', done ? 'bg-success/20 text-success' : 'bg-surface-2 text-text-muted')} aria-hidden>{done ? <Check className="size-3.5" /> : n}</span>
      <span className="min-w-0 space-y-1.5">
        <span className="block t-label">{title}{done && <span className="sr-only"> ✓</span>}</span>
        {body && <span className="block t-caption text-text-muted">{body}</span>}
        {children && <span className="flex flex-wrap items-center gap-1">{children}</span>}
      </span>
    </li>
  );
}

function FilmSettings({ value, onChange }: { value: FilmData['settings']; onChange: (v: FilmData['settings']) => void }) {
  const t = useTranslations('film');
  const openModal = useUi((s) => s.openModal);
  const locked = useLockedResolutions();
  return (
    <Popover>
      <PopoverTrigger asChild><Button variant="ghost" size="sm" data-testid="film-settings"><Settings2 />{t('settings.title')}</Button></PopoverTrigger>
      <PopoverContent align="end" className="w-[min(92vw,320px)] space-y-3">
        <div><div className="mb-1.5 t-label text-text-muted">{t('settings.model')}</div>
          <Select value={value.model} onValueChange={(model) => onChange({ ...value, model })} ariaLabel={t('settings.model')} options={VIDEO_MODELS.map((m) => ({ value: m, label: models.find((x) => x.slug === m)?.name ?? m }))} /></div>
        <div><div className="mb-1.5 t-label text-text-muted">{t('settings.resolution')}</div>
          <OptionChips value={value.resolution} onChange={(resolution) => onChange({ ...value, resolution })} options={resOf(value.model)} ariaLabel={t('settings.resolution')} locked={locked} onLocked={() => openModal('upgrade', { reason: 'resolution_locked' })} /></div>
        <div><div className="mb-1.5 t-label text-text-muted">{t('settings.aspect')}</div>
          <OptionChips value={value.aspectRatio} onChange={(aspectRatio) => onChange({ ...value, aspectRatio })} options={[...FILM_ASPECTS]} ariaLabel={t('settings.aspect')} /></div>
      </PopoverContent>
    </Popover>
  );
}

function ShotInspector({ shot, label, settings, gen, keyframeGen, chars, allowed, queued, onChange, onGenerate, projectId }: {
  shot: Shot; label: string; settings: FilmData['settings']; gen?: Generation; keyframeGen?: Generation; chars: Character[]; allowed: boolean; queued: boolean;
  onChange: (p: Partial<Shot>) => void; onGenerate: () => void; projectId: string;
}) {
  const t = useTranslations('film');
  const { data: me } = useMe();
  const openModal = useUi((s) => s.openModal);
  const create = useCreateGeneration();
  const params = React.useMemo(() => shotParams(shot, settings), [shot, settings]);
  const preview = useCostPreview('film.shot', params);
  const sq = useServerQuote('film.shot', params, preview.error?.code !== 'resolution_locked');
  const quote = sq.data ?? preview.quote;
  const kfParams = React.useMemo(() => keyframeParams(settings.aspectRatio), [settings.aspectRatio]);
  const kfQuote = useServerQuote('image.create', kfParams);
  const kfActive = isActive(keyframeGen);

  let state: GenerateState = 'ready';
  if (!me) state = 'signin';
  else if (preview.error?.code === 'resolution_locked') state = 'locked';
  else if (!quote) state = 'invalid';
  else if (me.wallet.balance < quote.total) state = 'insufficient';
  else if (create.isPending) state = 'submitting';
  else if (!shot.prompt.trim() || isActive(gen) || queued) state = 'invalid';

  const genKeyframe = async () => {
    if (!shot.prompt.trim()) return toast.warning(t('inspector.needPrompt'));
    try {
      const g = await create.mutateAsync({ tool: 'image.create', prompt: shot.prompt, params: kfParams, projectId });
      onChange({ keyframeGenId: g.id });
      toast.success(t('toast.keyframeStarted'));
    } catch (e) {
      if (!(e instanceof ApiClientError && ['insufficient_credits', 'resolution_locked', 'concurrency_limit'].includes(e.code))) toast.error(t('errors.generic'));
      else if (e.code === 'concurrency_limit') toast.warning(t('toast.concurrency'));
    }
  };
  const toggleCam = (c: CameraMove) => {
    if (c === 'static') return onChange({ camera: ['static'] });
    const cur = shot.camera.filter((x) => x !== 'static');
    const next = cur.includes(c) ? cur.filter((x) => x !== c) : [...cur, c].slice(-3);
    onChange({ camera: next.length ? next : ['static'] });
  };
  const onPrompt = (v: string) => {
    const handles = chars.filter((c) => new RegExp(`@${c.handle}\\b`).test(v)).map((c) => c.handle);
    onChange({ prompt: v, characters: [...new Set([...shot.characters.filter((h) => chars.some((c) => c.handle === h)), ...handles])] });
  };
  const toggleChar = (h: string) => onChange({ characters: shot.characters.includes(h) ? shot.characters.filter((x) => x !== h) : [...shot.characters, h].slice(0, 6) });

  return (
    <div className="space-y-3 rounded-lg border border-line bg-surface-1 p-3" data-testid="shot-inspector">
      <div className="flex items-center justify-between gap-2">
        <h2 className="t-label">{t('inspector.title')} <span className="font-mono text-text-muted">{label}</span></h2>
        {gen ? <span className="min-w-0 truncate">{gen.status === 'succeeded' ? <span className="t-caption text-success">{t('status.ready')}</span> : <StatusLine g={gen} />}</span> : queued ? <span className="t-caption text-text-muted">{t('status.queued')}</span> : null}
      </div>

      <PromptBox value={shot.prompt} onChange={onPrompt} kind="video" placeholder={t('inspector.promptPh')} minRows={3} maxLength={1500} id={`shot-${shot.id}`} ariaLabel={t('inspector.prompt')}
        mentions={chars.map((c) => ({ handle: c.handle, label: c.name, thumb: c.coverUrl, kind: 'character' as const }))} />

      <div className="rounded-md bg-surface-2 p-3">
        <div className="mb-2 flex items-center justify-between gap-2"><span className="t-label text-text-muted">{t('inspector.keyframe')}</span></div>
        <div className="relative aspect-video overflow-hidden rounded-sm bg-surface-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {shot.keyframe ? <img src={shot.keyframe} alt={t('inspector.keyframe')} className="size-full object-cover" data-testid="keyframe-img" /> : <div className="grid size-full place-items-center t-caption text-text-muted">{t('inspector.noKeyframe')}</div>}
          {kfActive && <div className="absolute inset-0 grid place-items-center bg-scrim t-caption text-bone"><span className="inline-flex items-center gap-1.5"><Loader2 className="size-4 animate-spin" />{keyframeGen?.progress ?? 0}%</span></div>}
          {shot.keyframe && !kfActive && <button type="button" onClick={() => onChange({ keyframe: null })} className="absolute end-1.5 top-1.5 grid size-7 place-items-center rounded-full bg-scrim text-bone" aria-label={t('inspector.removeKeyframe')}><X className="size-3.5" /></button>}
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <Button variant="secondary" size="sm" onClick={genKeyframe} disabled={kfActive || create.isPending} data-testid="gen-keyframe">
            <Wand2 />{t('inspector.generateKeyframe')}{kfQuote.data && <Credits value={kfQuote.data.total} className="text-ember-ink" />}
          </Button>
          <MediaPickerPopover kind="image" onPick={(r) => onChange({ keyframe: r.url, keyframeGenId: null, keyframeAsset: r.assetId ?? null })} align="end">
            <Button variant="secondary" size="sm" data-testid="pick-keyframe"><ImagePlus />{t('inspector.pickKeyframe')}</Button>
          </MediaPickerPopover>
        </div>
      </div>

      <div className="rounded-md bg-surface-2 p-3">
        <div className="mb-2 t-label text-text-muted">{t('inspector.camera')}</div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('inspector.camera')}>
          {CAMERA_MOVES.map((c) => (
            <button key={c} type="button" aria-pressed={shot.camera.includes(c)} onClick={() => toggleCam(c)} data-testid={`cam-${c}`}
              className={cn('h-8 rounded-sm border px-2.5 t-caption transition-colors', shot.camera.includes(c) ? 'border-text/40 bg-surface-3 text-text' : 'border-line text-text-muted hover:bg-surface-3 hover:text-text')}>
              {t(`camera.${c}`)}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-md bg-surface-2 p-3">
        <div className="mb-2 t-label text-text-muted">{t('inspector.duration')}</div>
        <OptionChips value={shot.duration} onChange={(duration) => onChange({ duration })} options={[...SHOT_DURATIONS]} ariaLabel={t('inspector.duration')} format={(v) => `${v}s`} />
      </div>

      <div className="rounded-md bg-surface-2 p-3">
        <div className="mb-2 flex items-center justify-between gap-2"><span className="t-label text-text-muted">{t('inspector.characters')}</span><span className="t-caption text-text-muted">{t('inspector.mentionHint')}</span></div>
        {chars.length === 0 ? (
          <p className="t-caption text-text-muted">{t('inspector.noCharacters')} <Link href="/app/characters" className="text-text underline-offset-2 hover:underline">{t('inspector.createCharacter')}</Link></p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {chars.map((c) => (
              <button key={c.id} type="button" aria-pressed={shot.characters.includes(c.handle)} onClick={() => toggleChar(c.handle)}
                className={cn('inline-flex h-9 items-center gap-1.5 rounded-sm border pe-2.5 ps-1 t-caption', shot.characters.includes(c.handle) ? 'border-text/40 bg-surface-3 text-text' : 'border-line text-text-muted hover:bg-surface-3')}>
                <Avatar seed={c.id} name={c.name} src={c.coverUrl} size={26} /><span dir="ltr">@{c.handle}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {gen?.status === 'succeeded' && gen.outputs[0] && (
        <video src={gen.outputs[0].url} poster={gen.outputs[0].thumbUrl} controls muted playsInline className="w-full rounded-md bg-ink" />
      )}

      <GenerateButton quote={quote} state={state} onGenerate={allowed ? onGenerate : () => openModal('upgrade', { reason: 'filmStudio' })}
        label={gen?.status === 'succeeded' ? t('inspector.regenerate') : t('inspector.generate')}
        progress={isActive(gen) ? gen!.progress : null} etaSec={gen?.etaSec ?? null}
        onGetCredits={() => openModal('topup', { needed: quote?.total, balance: me?.wallet.balance })} onUpgrade={() => openModal('upgrade', { reason: 'resolution_locked' })}
        disabledReason={!shot.prompt.trim() ? t('inspector.needPrompt') : undefined} testId="generate-shot" />
    </div>
  );
}
