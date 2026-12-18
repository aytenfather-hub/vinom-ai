'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { AnimatePresence, motion } from 'motion/react';
import { useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft, Check, Download, Film, GripVertical, Loader2, MessageSquare, Minus, Pencil, Plus, Send, Trash2, Upload, X,
} from 'lucide-react';
import { toast } from 'sonner';
import { Link, useRouter } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import { Switch, Segmented, Progress } from '@/components/ui/controls';
import { Tabs } from '@/components/ui/tabs';
import { Skeleton } from '@/components/ui/card';
import { ConfirmDialog, Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/menu';
import { Credits } from '@/components/ui/spark';
import { OptionChips } from '@/components/studio/pickers';
import { GenerateButton } from '@/components/studio/generate-button';
import { useStudioGenerate } from '@/components/studio/use-generate';
import { StatusLine, Dots } from '@/components/studio/result-card';
import { SequencePlayer, clipAt, type SeqClip } from '@/components/film/sequence-player';
import { ApiClientError, api } from '@/lib/api/client';
import { useGenerations } from '@/lib/api/hooks';
import { useUi } from '@/lib/stores/ui';
import { pickImage } from '@/lib/samples';
import { cn, fmtRelative } from '@/lib/utils';
import type { Generation } from '@/lib/types';
import { mk, promoWas, useCreateExport, useDeleteMProject, useDirectorChat, useMProject, usePromo, useServerQuote, useLockedResolutions } from './api';
import { useComposePrompt, briefInputs, adTypeIcon } from './editor';
import { AD_TYPES, ASPECTS, RESOLUTIONS, adParams, type AdElements, type AdExport, type AdScene, type MProject } from './types';

type Patch = { name?: string; elements?: Partial<AdElements>; scenes?: AdScene[]; brief?: Partial<MProject['data']['brief']> };

/** Optimistic, debounced saves: the cache updates instantly, the server gets one merged PATCH. */
function useAutosave(id: string) {
  const qc = useQueryClient();
  const pending = React.useRef<Patch>({});
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const [state, setState] = React.useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const flush = React.useCallback(async () => {
    const body = pending.current;
    pending.current = {};
    timer.current = null;
    if (!Object.keys(body).length) return;
    setState('saving');
    try {
      const r = await api<{ project: MProject }>(`/api/mstudio/projects/${id}`, { method: 'PATCH', body });
      if (!timer.current) qc.setQueryData(mk.project(id), (old: MProject | undefined) => (old ? { ...r.project, data: { ...r.project.data, exports: old.data.exports, chat: old.data.chat } } : r.project));
      qc.invalidateQueries({ queryKey: mk.projects });
      setState('saved');
    } catch { setState('error'); }
  }, [id, qc]);
  const save = React.useCallback((p: Patch, delay = 500) => {
    qc.setQueryData<MProject>(mk.project(id), (old) => old && ({
      ...old, name: p.name ?? old.name,
      data: { ...old.data, brief: { ...old.data.brief, ...p.brief }, scenes: p.scenes ?? old.data.scenes, elements: { ...old.data.elements, ...p.elements } },
    }));
    const cur = pending.current;
    pending.current = { ...cur, ...p, elements: { ...cur.elements, ...p.elements }, brief: { ...cur.brief, ...p.brief } };
    if (!pending.current.elements || !Object.keys(pending.current.elements).length) delete pending.current.elements;
    if (!pending.current.brief || !Object.keys(pending.current.brief).length) delete pending.current.brief;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, delay);
  }, [flush, id, qc]);
  React.useEffect(() => () => { if (timer.current) { clearTimeout(timer.current); flush(); } }, [flush]);
  return { save, state };
}

export function MarketingWorkspace({ id }: { id: string }) {
  const t = useTranslations('mstudio');
  const q = useMProject(id);
  if (q.isLoading) return <div className="grid gap-4 p-4 xl:grid-cols-[300px_1fr_300px]"><Skeleton className="h-[60vh] rounded-lg" /><Skeleton className="h-[60vh] rounded-lg" /><Skeleton className="h-[60vh] rounded-lg" /></div>;
  if (!q.data) return <div className="p-10 text-center t-body text-text-muted">{t('errors.notFound')}</div>;
  return <WorkspaceInner project={q.data} />;
}

function WorkspaceInner({ project }: { project: MProject }) {
  const t = useTranslations('mstudio');
  const router = useRouter();
  const { save, state: saveState } = useAutosave(project.id);
  const del = useDeleteMProject();
  const d = project.data;
  const [time, setTime] = React.useState(0);
  const [playing, setPlaying] = React.useState(false);
  const [source, setSource] = React.useState<'draft' | 'render'>('draft');
  const [rightTab, setRightTab] = React.useState<'details' | 'queue'>('details');
  const [exportOpen, setExportOpen] = React.useState(false);
  const [confirmDel, setConfirmDel] = React.useState(false);
  const [editingName, setEditingName] = React.useState(false);
  const [name, setName] = React.useState(project.name);
  React.useEffect(() => setName(project.name), [project.name]);

  const gens = useGenerations({ projectId: project.id, toolPrefix: 'mstudio', limit: 50 });
  const latest = gens.data?.items.find((g) => g.status === 'succeeded' && g.outputs[0]);
  React.useEffect(() => { if (latest) setSource('render'); }, [latest?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const clips: SeqClip[] = source === 'render' && latest
    ? [{ id: latest.id, duration: Number(latest.params.duration ?? 10), video: latest.outputs[0].url, poster: latest.outputs[0].thumbUrl, seed: latest.id }]
    : d.scenes.map((s) => ({ id: s.id, duration: s.duration, poster: pickImage(d.brief.aspectRatio, s.id).file, seed: s.id, label: s.title || t(`beats.${s.beat}`) }));
  const totalSec = d.scenes.reduce((n, s) => n + s.duration, 0);
  const current = source === 'draft' ? clipAt(clips, time).index : -1;
  const seekScene = (i: number) => { setSource('draft'); setPlaying(false); setTime(d.scenes.slice(0, i).reduce((n, s) => n + s.duration, 0) + 0.01); };

  const setScenes = (scenes: AdScene[]) => save({ scenes }, 0);
  const rename = () => { setEditingName(false); if (name.trim() && name.trim() !== project.name) save({ name: name.trim() }, 0); else setName(project.name); };

  return (
    <div className="flex min-h-[calc(100dvh-56px)] flex-col">
      {/* top bar */}
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2 sm:px-4">
        <Button asChild variant="ghost" size="icon"><Link href="/app/marketing" aria-label={t('workspace.back')}><ArrowLeft className="rtl:-scale-x-100" /></Link></Button>
        {editingName ? (
          <form onSubmit={(e) => { e.preventDefault(); rename(); }} className="min-w-0 flex-1">
            <Input autoFocus value={name} onChange={(e) => setName(e.target.value.slice(0, 80))} onBlur={rename} aria-label={t('workspace.name')} className="h-9 max-w-sm" />
          </form>
        ) : (
          <button type="button" onClick={() => setEditingName(true)} className="group flex min-w-0 flex-1 items-center gap-2 text-start" aria-label={t('workspace.rename')}>
            <h1 className="truncate text-[17px] font-semibold">{project.name}</h1>
            <Pencil className="size-3.5 shrink-0 text-text-muted opacity-0 group-hover:opacity-100" />
          </button>
        )}
        <span className="t-caption text-text-muted" aria-live="polite" data-testid="save-state">
          {saveState === 'saving' ? t('workspace.saving') : saveState === 'error' ? t('workspace.saveError') : saveState === 'saved' ? t('workspace.saved') : ''}
        </span>
        <Button variant="secondary" size="sm" onClick={() => setExportOpen(true)} data-testid="open-export"><Upload />{t('export.open')}</Button>
        <Button variant="ghost" size="icon" onClick={() => setConfirmDel(true)} aria-label={t('workspace.delete')}><Trash2 /></Button>
      </div>

      <div className="grid min-h-0 flex-1 gap-3 p-3 xl:grid-cols-[300px_minmax(0,1fr)_300px] xl:p-4">
        {/* centre: preview */}
        <section className="min-w-0 space-y-3 xl:order-2" aria-label={t('workspace.preview')}>
          <div className="flex items-center justify-between gap-2">
            <Segmented size="sm" value={source} onChange={(v) => { setSource(v); setTime(0); setPlaying(false); }} ariaLabel={t('workspace.source')}
              options={[{ value: 'draft', label: t('workspace.draft') }, { value: 'render', label: t('workspace.render'), disabled: !latest }]} />
            <span className="t-caption text-text-muted" dir="ltr">{d.brief.aspectRatio} · {totalSec}s</span>
          </div>
          <div className={cn('mx-auto w-full', d.brief.aspectRatio === '9:16' ? 'max-w-[340px]' : d.brief.aspectRatio === '4:5' || d.brief.aspectRatio === '1:1' ? 'max-w-[460px]' : 'max-w-[760px]')}>
            <SequencePlayer clips={clips} time={time} onTime={setTime} playing={playing} onPlayingChange={setPlaying} aspect={d.brief.aspectRatio} testId="ms-player">
              <Overlays el={d.elements} />
            </SequencePlayer>
          </div>
          <SceneStrip scenes={d.scenes} current={current} onSeek={seekScene} onChange={setScenes} />
          <RenderBar project={project} onStarted={() => setRightTab('queue')} />
        </section>

        {/* start: director chat */}
        <section className="min-w-0 xl:order-1" aria-label={t('chat.title')}>
          <DirectorChat project={project} />
        </section>

        {/* end: details / render queue */}
        <section className="min-w-0 rounded-lg border border-line bg-surface-1 xl:order-3" aria-label={t('details.title')}>
          <Tabs value={rightTab} onChange={setRightTab} size="sm" className="px-2" layoutId="ms-right-tabs"
            items={[{ value: 'details', label: t('details.title') }, { value: 'queue', label: t('queue.title'), count: (gens.data?.items.filter((g) => g.status === 'queued' || g.status === 'running').length ?? 0) + d.exports.filter((e) => e.status !== 'done').length || undefined }]} />
          <div className="p-3">
            {rightTab === 'details' ? <DetailsPanel project={project} save={save} /> : <RenderQueue items={gens.data?.items ?? []} exports={d.exports} />}
          </div>
        </section>
      </div>

      <ExportDialog open={exportOpen} onOpenChange={setExportOpen} projectId={project.id} onCreated={() => setRightTab('queue')} />
      <ConfirmDialog open={confirmDel} onOpenChange={setConfirmDel} title={t('workspace.deleteTitle')} description={t('workspace.deleteBody')} confirmLabel={t('workspace.delete')} cancelLabel={t('workspace.cancel')} danger
        pending={del.isPending}
        onConfirm={async () => { await del.mutateAsync(project.id).catch(() => toast.error(t('errors.generic'))); setConfirmDel(false); toast.success(t('workspace.deleted')); router.push('/app/marketing'); }} />
    </div>
  );
}

function Overlays({ el }: { el: AdElements }) {
  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-[5%]" data-testid="ms-overlays">
      <div className="flex items-start justify-between gap-2">
        {el.showHeadline && el.headline ? <p className="max-w-[80%] text-balance text-[clamp(14px,3.2vw,26px)] font-extrabold uppercase leading-tight text-bone [text-shadow:0_2px_12px_var(--scrim)]" data-testid="ov-headline">{el.headline}</p> : <span />}
        {el.showPrice && el.price ? <span className="shrink-0 rounded-sm border border-bone/60 bg-scrim px-2 py-1 font-mono text-[clamp(11px,2vw,15px)] font-semibold text-bone backdrop-blur-sm" data-testid="ov-price">{el.price}</span> : null}
      </div>
      {el.showCta && el.cta ? <span className="self-center rounded-full border border-bone/70 bg-scrim px-4 py-2 text-[clamp(11px,2.2vw,15px)] font-bold text-bone backdrop-blur-sm" data-testid="ov-cta">{el.cta}</span> : null}
    </div>
  );
}

function SceneStrip({ scenes, current, onSeek, onChange }: { scenes: AdScene[]; current: number; onSeek: (i: number) => void; onChange: (s: AdScene[]) => void }) {
  const t = useTranslations('mstudio');
  const [drag, setDrag] = React.useState<number | null>(null);
  const update = (i: number, p: Partial<AdScene>) => onChange(scenes.map((s, k) => (k === i ? { ...s, ...p } : s)));
  const move = (from: number, to: number) => { if (from === to) return; const next = [...scenes]; const [x] = next.splice(from, 1); next.splice(to, 0, x); onChange(next); };
  const add = () => onChange([...scenes, { id: `scn_${Date.now().toString(36)}`, beat: 'custom', prompt: '', duration: 2 }]);
  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <h2 className="t-label text-text-muted">{t('workspace.scenes', { n: scenes.length })}</h2>
        <Button variant="ghost" size="sm" onClick={add} disabled={scenes.length >= 12} data-testid="ms-add-scene"><Plus />{t('workspace.addScene')}</Button>
      </div>
      <ol className="no-scrollbar flex gap-2 overflow-x-auto pb-1" data-testid="scene-strip">
        {scenes.map((s, i) => (
          <li key={s.id} draggable onDragStart={() => setDrag(i)} onDragOver={(e) => e.preventDefault()} onDrop={() => { if (drag !== null) move(drag, i); setDrag(null); }}
            className={cn('w-44 shrink-0 overflow-hidden rounded-md border bg-surface-1 transition-colors', current === i ? 'border-text' : 'border-line')}>
            <button type="button" onClick={() => onSeek(i)} className="relative block aspect-video w-full" aria-label={t('workspace.playScene', { n: i + 1 })}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={pickImage('16:9', s.id).file} alt="" className="size-full object-cover" />
              <span className="absolute start-1.5 top-1.5 rounded-[6px] bg-scrim px-1.5 py-0.5 text-[10px] font-semibold text-bone">{i + 1} · {s.title || t(`beats.${s.beat}`)}</span>
              <GripVertical className="absolute end-1 top-1.5 size-4 text-bone opacity-70" aria-hidden />
            </button>
            <div className="space-y-1.5 p-2">
              <p className="line-clamp-2 min-h-[2.5em] t-caption text-text-muted">{s.prompt || t('workspace.emptyPrompt')}</p>
              <div className="flex items-center justify-between gap-1">
                <div className="flex items-center gap-0.5">
                  <button type="button" onClick={() => update(i, { duration: Math.max(1, s.duration - 1) })} className="grid size-7 place-items-center rounded-sm hover:bg-surface-2" aria-label={t('workspace.shorter')}><Minus className="size-3.5" /></button>
                  <span className="w-7 text-center font-mono text-[12px]" dir="ltr">{s.duration}s</span>
                  <button type="button" onClick={() => update(i, { duration: Math.min(15, s.duration + 1) })} className="grid size-7 place-items-center rounded-sm hover:bg-surface-2" aria-label={t('workspace.longer')}><Plus className="size-3.5" /></button>
                </div>
                <div className="flex items-center">
                  <SceneEdit scene={s} onSave={(p) => update(i, p)} />
                  <button type="button" onClick={() => onChange(scenes.filter((_, k) => k !== i))} disabled={scenes.length <= 1} className="grid size-7 place-items-center rounded-sm text-text-muted hover:bg-surface-2 hover:text-text disabled:opacity-40" aria-label={t('workspace.removeScene')}><Trash2 className="size-3.5" /></button>
                </div>
              </div>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

function SceneEdit({ scene, onSave }: { scene: AdScene; onSave: (p: Partial<AdScene>) => void }) {
  const t = useTranslations('mstudio');
  const [open, setOpen] = React.useState(false);
  const [title, setTitle] = React.useState(scene.title ?? '');
  const [prompt, setPrompt] = React.useState(scene.prompt);
  React.useEffect(() => { if (open) { setTitle(scene.title ?? ''); setPrompt(scene.prompt); } }, [open, scene]);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger className="grid size-7 place-items-center rounded-sm text-text-muted hover:bg-surface-2 hover:text-text" aria-label={t('workspace.editScene')}><Pencil className="size-3.5" /></PopoverTrigger>
      <PopoverContent className="w-[min(90vw,320px)] space-y-2" align="end">
        <Input value={title} onChange={(e) => setTitle(e.target.value.slice(0, 80))} placeholder={t(`beats.${scene.beat}`)} aria-label={t('workspace.sceneTitle')} />
        <Textarea rows={4} value={prompt} onChange={(e) => setPrompt(e.target.value.slice(0, 800))} aria-label={t('workspace.scenePrompt')} />
        <Button size="sm" className="w-full" onClick={() => { onSave({ title: title.trim() || undefined, prompt }); setOpen(false); }}><Check />{t('workspace.apply')}</Button>
      </PopoverContent>
    </Popover>
  );
}

/** The one ember action in the workspace: render the ad (mstudio.ad, server-priced). */
function RenderBar({ project, onStarted }: { project: MProject; onStarted: () => void }) {
  const t = useTranslations('mstudio');
  const compose = useComposePrompt();
  const promo = usePromo();
  const d = project.data;
  const params = React.useMemo(() => adParams({ ...d.brief, duration: Math.min(30, Math.max(5, d.scenes.reduce((n, s) => n + s.duration, 0))) }), [d.brief, d.scenes]);
  const prompt = React.useMemo(() => [compose(d.brief), ...d.scenes.map((s, i) => `${i + 1}. ${s.prompt} (${s.duration}s)`)].join('\n').slice(0, 3900), [compose, d.brief, d.scenes]);
  const inputs = React.useMemo(() => briefInputs(d.brief), [d.brief]);
  const g = useStudioGenerate({ tool: 'mstudio.ad', params, prompt, inputs, requirePrompt: false, projectId: project.id, onCreated: onStarted });
  const sq = useServerQuote('mstudio.ad', params, g.state !== 'locked');
  const shown = sq.data ?? g.quote;
  return (
    <div className="flex flex-col gap-2 rounded-md bg-surface-1 p-3 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5 t-caption text-text-muted">
          <span className="inline-flex items-center gap-1 [&_svg]:size-3.5">{adTypeIcon[d.brief.adType]}{t(`adTypes.${d.brief.adType}`)}</span>
          <span aria-hidden>·</span><span dir="ltr">{params.duration}s · {params.resolution} · {params.aspectRatio}</span>
        </div>
        <p className="mt-0.5 t-caption text-text-muted">{t('workspace.renderNote')}</p>
      </div>
      <GenerateButton {...g.buttonProps} quote={shown} strikeCost={g.state === 'ready' ? promoWas(shown?.total, promo.data) : null} label={t('workspace.renderAd')} className="sm:w-72" testId="ms-render" />
    </div>
  );
}

function DirectorChat({ project }: { project: MProject }) {
  const t = useTranslations('mstudio');
  const chat = useDirectorChat(project.id);
  const [msg, setMsg] = React.useState('');
  const [optimistic, setOptimistic] = React.useState<string | null>(null);
  const listRef = React.useRef<HTMLDivElement>(null);
  const msgs = project.data.chat;
  React.useEffect(() => { listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' }); }, [msgs.length, optimistic]);
  const send = async (text: string) => {
    const m = text.trim();
    if (!m || chat.isPending) return;
    setMsg(''); setOptimistic(m);
    try { await chat.mutateAsync(m); } catch (e) { toast.error(e instanceof ApiClientError ? e.message : t('errors.generic')); setMsg(m); }
    setOptimistic(null);
  };
  const suggestions = ['shorter', 'hook', 'proof', 'arabic', 'mood'] as const;
  return (
    <div className="flex h-[440px] flex-col rounded-lg border border-line bg-surface-1 xl:h-[calc(100dvh-56px-58px-32px)]" data-testid="director-chat">
      <div className="flex items-center gap-2 border-b border-line px-3 py-2.5">
        <MessageSquare className="size-4 text-text-muted" />
        <h2 className="t-label">{t('chat.title')}</h2>
      </div>
      <div ref={listRef} className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3" aria-live="polite">
        {msgs.map((m) => (
          <div key={m.id} className={cn('flex', m.role === 'user' ? 'justify-end' : 'justify-start')}>
            <div className={cn('max-w-[88%] rounded-md px-3 py-2 t-body', m.role === 'user' ? 'bg-surface-3 text-text' : 'bg-surface-2 text-text')}>
              {m.role === 'user' ? m.text : t(`chat.replies.${m.key ?? 'restyled'}`, (m.vars ?? {}) as Record<string, string | number>)}
            </div>
          </div>
        ))}
        {optimistic && (
          <>
            <div className="flex justify-end"><div className="max-w-[88%] rounded-md bg-surface-3 px-3 py-2 t-body">{optimistic}</div></div>
            <div className="flex justify-start"><div className="rounded-md bg-surface-2 px-3 py-2.5 text-text-muted" aria-label={t('chat.typing')}><Dots /></div></div>
          </>
        )}
      </div>
      <div className="no-scrollbar flex gap-1.5 overflow-x-auto px-3 pb-2">
        {suggestions.map((s) => (
          <button key={s} type="button" onClick={() => send(t(`chat.suggestions.${s}`))} disabled={chat.isPending} className="h-8 shrink-0 rounded-sm border border-line px-2.5 t-caption text-text-muted hover:bg-surface-2 hover:text-text disabled:opacity-50">
            {t(`chat.suggestions.${s}`)}
          </button>
        ))}
      </div>
      <form onSubmit={(e) => { e.preventDefault(); send(msg); }} className="flex items-end gap-2 border-t border-line p-2.5">
        <Textarea rows={1} value={msg} onChange={(e) => setMsg(e.target.value.slice(0, 500))} placeholder={t('chat.placeholder')} aria-label={t('chat.placeholder')}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(msg); } }} className="max-h-28 min-h-10 resize-none" data-testid="chat-input" />
        <Button type="submit" variant="secondary" size="icon" disabled={!msg.trim() || chat.isPending} aria-label={t('chat.send')} data-testid="chat-send">
          {chat.isPending ? <Loader2 className="animate-spin" /> : <Send className="rtl:-scale-x-100" />}
        </Button>
      </form>
    </div>
  );
}

function DetailsPanel({ project, save }: { project: MProject; save: (p: Patch, delay?: number) => void }) {
  const t = useTranslations('mstudio');
  const openModal = useUi((s) => s.openModal);
  const el = project.data.elements;
  const b = project.data.brief;
  const row = (key: 'headline' | 'cta' | 'price', show: 'showHeadline' | 'showCta' | 'showPrice', max: number) => (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={`el-${key}`} className="t-label text-text-muted">{t(`details.${key}`)}</label>
        <Switch checked={el[show]} onCheckedChange={(v) => save({ elements: { [show]: v } }, 0)} aria-label={t('details.show', { item: t(`details.${key}`) })} />
      </div>
      <Input id={`el-${key}`} value={el[key]} onChange={(e) => save({ elements: { [key]: e.target.value.slice(0, max) } })} disabled={!el[show]} data-testid={`el-${key}`} />
    </div>
  );
  const locked = useLockedResolutions();
  return (
    <div className="space-y-4" data-testid="details-panel">
      <p className="t-caption text-text-muted">{t('details.body')}</p>
      {row('headline', 'showHeadline', 80)}
      {row('cta', 'showCta', 40)}
      {row('price', 'showPrice', 24)}
      <div className="space-y-3 border-t border-line pt-4">
        <div className="t-label text-text-muted">{t('details.format')}</div>
        <div className="flex flex-wrap gap-1.5">
          {AD_TYPES.map((a) => (
            <button key={a} type="button" aria-pressed={b.adType === a} onClick={() => save({ brief: { adType: a } }, 0)}
              className={cn('inline-flex h-8 items-center gap-1 rounded-sm border px-2 t-caption [&_svg]:size-3.5', b.adType === a ? 'border-text/40 bg-surface-3 text-text' : 'border-line text-text-muted hover:bg-surface-2')}>
              {adTypeIcon[a]}{t(`adTypes.${a}`)}
            </button>
          ))}
        </div>
        <OptionChips value={b.aspectRatio} onChange={(v) => save({ brief: { aspectRatio: v } }, 0)} options={[...ASPECTS]} ariaLabel={t('editor.aspect')} />
        <OptionChips value={b.resolution} onChange={(v) => save({ brief: { resolution: v } }, 0)} options={[...RESOLUTIONS]} ariaLabel={t('editor.resolution')}
          locked={locked} onLocked={() => openModal('upgrade', { reason: 'resolution_locked' })} />
      </div>
    </div>
  );
}

function RenderQueue({ items, exports }: { items: Generation[]; exports: AdExport[] }) {
  const t = useTranslations('mstudio');
  const locale = useLocale();
  if (!items.length && !exports.length) return <p className="py-8 text-center t-body text-text-muted">{t('queue.empty')}</p>;
  return (
    <div className="space-y-4" data-testid="render-queue">
      {exports.length > 0 && (
        <div>
          <h3 className="mb-2 t-label text-text-muted">{t('queue.exports')}</h3>
          <ul className="space-y-2">
            <AnimatePresence initial={false}>
              {exports.map((e) => (
                <motion.li key={e.id} layout initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} className="rounded-md bg-surface-2 p-2.5" data-testid="export-row" data-status={e.status}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="t-label" dir="ltr">{e.format.toUpperCase()} · {e.resolution}</span>
                    {e.status === 'done' && e.url ? (
                      <a href={e.url} download className="inline-flex h-8 items-center gap-1 rounded-sm px-2 t-caption text-text hover:bg-surface-3" data-testid="export-download"><Download className="size-3.5" />{t('queue.download')}</a>
                    ) : <span className="t-caption text-text-muted" dir="ltr">{e.status === 'queued' ? t('queue.queued') : `${e.progress}%`}</span>}
                  </div>
                  {e.status !== 'done' && <Progress value={e.progress} className="mt-2" />}
                  <div className="mt-1 t-caption text-text-muted">{t(`export.captions.${e.captions}`)} · {fmtRelative(e.createdAt, locale)}</div>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        </div>
      )}
      {items.length > 0 && (
        <div>
          <h3 className="mb-2 t-label text-text-muted">{t('queue.renders')}</h3>
          <ul className="space-y-2">
            {items.map((g) => (
              <li key={g.id} className="flex items-center gap-2.5 rounded-md bg-surface-2 p-2">
                <div className="size-12 shrink-0 overflow-hidden rounded-sm bg-surface-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {g.outputs[0]?.thumbUrl ? <img src={g.outputs[0].thumbUrl} alt="" className="size-full object-cover" /> : <Film className="m-auto mt-3.5 size-5 text-text-muted" />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate t-label">{t(`adTypes.${String(g.params.adType)}` as never)}</span>
                    <Credits value={g.cost} className="text-[11px] text-ember-ink" />
                  </div>
                  {g.status === 'succeeded' ? <span className="t-caption text-success">{t('queue.ready')}</span> : <StatusLine g={g} />}
                  {g.status === 'running' && <Progress value={g.progress} className="mt-1" />}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function ExportDialog({ open, onOpenChange, projectId, onCreated }: { open: boolean; onOpenChange: (v: boolean) => void; projectId: string; onCreated: () => void }) {
  const t = useTranslations('mstudio');
  const openModal = useUi((s) => s.openModal);
  const create = useCreateExport(projectId);
  const [format, setFormat] = React.useState<AdExport['format']>('mp4');
  const [resolution, setResolution] = React.useState<AdExport['resolution']>('1080p');
  const [captions, setCaptions] = React.useState<AdExport['captions']>('burned');
  const locked = useLockedResolutions();
  React.useEffect(() => { if ((locked as string[]).includes(resolution)) setResolution('720p'); }, [locked.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const submit = async () => {
    try {
      await create.mutateAsync({ format, resolution, captions });
      toast.success(t('export.started'));
      onOpenChange(false);
      onCreated();
    } catch (e) {
      if (e instanceof ApiClientError && e.code === 'resolution_locked') openModal('upgrade', { reason: 'resolution_locked' });
      else toast.error(t('errors.generic'));
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm" data-testid="export-dialog">
        <DialogHeader>
          <DialogTitle>{t('export.title')}</DialogTitle>
          <DialogDescription>{t('export.body')}</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <div><div className="mb-1.5 t-label text-text-muted">{t('export.format')}</div>
            <OptionChips value={format} onChange={setFormat} options={['mp4', 'mov', 'gif']} ariaLabel={t('export.format')} format={(v) => v.toUpperCase()} /></div>
          <div><div className="mb-1.5 t-label text-text-muted">{t('export.resolution')}</div>
            <OptionChips value={resolution} onChange={setResolution} options={['720p', '1080p', '4K']} ariaLabel={t('export.resolution')} locked={locked} onLocked={() => openModal('upgrade', { reason: 'resolution_locked' })} /></div>
          <div><div className="mb-1.5 t-label text-text-muted">{t('export.captionsLabel')}</div>
            <Segmented value={captions} onChange={setCaptions} ariaLabel={t('export.captionsLabel')} className="flex w-full [&>button]:flex-1"
              options={(['off', 'burned', 'srt'] as const).map((c) => ({ value: c, label: t(`export.captions.${c}`) }))} /></div>
          <p className="t-caption text-text-muted">{t('export.free')}</p>
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}><X />{t('workspace.cancel')}</Button>
          <Button variant="secondary" onClick={submit} disabled={create.isPending} data-testid="export-submit">{create.isPending ? <Loader2 className="animate-spin" /> : <Upload />}{t('export.submit')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
