'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { ArrowDown, ArrowUp, Captions, Clapperboard, Download, FileText, FolderPlus, Frame as FrameIcon, Loader2, Music, Pause, Play, Plus, Trash2, Type } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Progress, Slider, Switch } from '@/components/ui/controls';
import { SourcePicker } from '@/components/edit/source-picker';
import { isUnsavedSample, sampleFile, toInput } from '@/components/edit/media-utils';
import { assetRef, MediaPickerPopover, type RefItem } from '@/components/studio/reference-uploader';
import { api, ApiClientError } from '@/lib/api/client';
import { useFeature } from '@/lib/api/catalog';
import { editorMediaUrl } from '@/lib/editor/media-hosts';
import { takeHandoff } from '@/lib/editor/handoff';
import { useCostPreview, useCreateGeneration, useGenerations, useMe, useUploadAsset } from '@/lib/api/hooks';
import { useAssetDetail } from '@/lib/api/library';
import { useUi } from '@/lib/stores/ui';
import { fonts, FONTS_CSS } from '@/lib/fonts/catalog';
import { cleanCues, toSrt, toVtt, type Cue } from '@/lib/subtitles/cues';
import { defaultSubStyle, drawOverlays, exportVideo, FRAMES, frameRatio, recorderMime, type Frame, type SubStyle, type TextLayer } from '@/lib/subtitles/draw';

/** Uploads above this are refused by the server (same limit as any upload). */
const LIBRARY_MAX_BYTES = 6 * 1024 * 1024;
import { clipStarts, locate, move, toOutput } from '@/lib/editor/timeline';
import { cn } from '@/lib/utils';
import { usePaymentsLive } from '@/lib/use-payments';

type Lang = 'ar' | 'en' | 'auto';
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}.${Math.floor((s % 1) * 10)}`;

type Clip = { id: string; ref: RefItem; duration: number; in: number; out: number };

/** Reads a video's length in the browser (the library item may not carry one). */
function probeDuration(url: string, known?: number): Promise<number> {
  if (known && known > 0) return Promise.resolve(known);
  return new Promise((res) => {
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.onloadedmetadata = () => res(Number.isFinite(v.duration) ? v.duration : 0);
    v.onerror = () => res(0);
    v.src = url;
  });
}

function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** /app/editor — video editor v1 (flag `studio.video_editor`): trim, text layers, subtitles (auto Arabic via speech-to-text), export in the browser. */
export function VideoEditor({ assetId, fromFilm }: { assetId?: string; fromFilm?: boolean } = {}) {
  const canPay = usePaymentsLive();
  const on = useFeature('studio.video_editor');
  // our storage sends no CORS header: load clips and music through our own site so they can be recorded (flag editor.media_proxy)
  const proxy = useFeature('editor.media_proxy');
  // samples are used as they are (no copy, no scan) until a server step needs them: switch editor.samples_direct
  const samplesDirect = useFeature('editor.samples_direct');
  const media = React.useCallback((u: string | undefined) => editorMediaUrl(u, proxy), [proxy]);
  const t = useTranslations('editor');
  const { data: me } = useMe();
  const openModal = useUi((s) => s.openModal);
  const create = useCreateGeneration();
  const [clips, setClips] = React.useState<Clip[]>([]);
  const [active, setActive] = React.useState(0);
  const [now, setNow] = React.useState(0);
  const [playing, setPlaying] = React.useState(false);
  const [cues, setCues] = React.useState<Cue[]>([]);
  const [style, setStyle] = React.useState<SubStyle>(defaultSubStyle);
  const [layers, setLayers] = React.useState<TextLayer[]>([]);
  const [lang, setLang] = React.useState<Lang>('ar');
  const [jobId, setJobId] = React.useState<string | null>(null);
  const [exporting, setExporting] = React.useState<number | null>(null);
  const [frame, setFrame] = React.useState<Frame>('original');
  const [music, setMusic] = React.useState<RefItem | null>(null);
  const [musicVol, setMusicVol] = React.useState(0.6);
  const [sourceVol, setSourceVol] = React.useState(1);
  const [lastExport, setLastExport] = React.useState<{ blob: Blob; ext: string; saved?: boolean } | null>(null);
  const upload = useUploadAsset();
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const musicRef = React.useRef<HTMLAudioElement>(null);
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const abortRef = React.useRef<AbortController | null>(null);
  /** where to seek (and whether to play) once the next clip has loaded in the preview */
  const pendingRef = React.useRef<{ local: number; play: boolean } | null>(null);
  const switchingRef = React.useRef(false);
  const clipsRef = React.useRef(clips);
  React.useEffect(() => { clipsRef.current = clips; }, [clips]);

  // opened from the library ("Use in…" → ?asset=<id>): start with that video
  const linked = useAssetDetail(on && assetId ? assetId : null);
  const linkedDone = React.useRef(false);
  React.useEffect(() => {
    const a = linked.data?.asset;
    if (!a || linkedDone.current || a.kind !== 'video' || a.trashedAt) return;
    linkedDone.current = true;
    const r = assetRef(a);
    void probeDuration(media(r.url), r.durationSec).then((d) => setClips((cs) => (cs.length ? cs : [{ id: crypto.randomUUID(), ref: r, duration: d, in: 0, out: d }])));
  }, [linked.data]);

  // opened from Film Studio ("Open in editor" → ?from=film): start with the film's finished shots, in order
  const handoffDone = React.useRef(false);
  React.useEffect(() => {
    if (!on || !fromFilm || handoffDone.current) return;
    handoffDone.current = true;
    const list = takeHandoff();
    if (!list.length) { toast.info(t('handoff.none')); return; }
    void Promise.all(list.map(async (c) => {
      const r: RefItem = { id: c.id, url: c.url, kind: 'video', name: c.name, thumbUrl: c.thumbUrl, durationSec: c.durationSec };
      const d = await probeDuration(media(r.url), r.durationSec).catch(() => r.durationSec ?? 5);
      return { id: crypto.randomUUID(), ref: r, duration: d, in: 0, out: d } as Clip;
    })).then((cs) => { setClips((old) => (old.length ? old : cs)); toast.success(t('handoff.loaded', { n: cs.length })); });
  }, [on, fromFilm]);

  const first = clips[0];
  const clip = clips[active];
  const { total } = clipStarts(clips);
  const sec = Math.ceil(first?.duration ?? 0);
  const { quote, error: quoteErr } = useCostPreview('edit.subtitles', { model: 'eleven-scribe', duration: Math.max(1, Math.min(600, sec || 1)), language: lang });
  const gens = useGenerations({ toolPrefix: 'edit.subtitles', limit: 10 });
  const job = jobId ? gens.data?.items.find((g) => g.id === jobId) : undefined;

  // a finished subtitles job → load its cues once
  React.useEffect(() => {
    if (!job || !jobId) return;
    if (job.status === 'succeeded') {
      setJobId(null);
      api<{ cues: Cue[] }>(`/api/editor/subtitles/${job.id}`).then((r) => {
        // the words were heard in the first clip's own time → move them onto the output timeline
        const c0 = clipsRef.current[0];
        const len = c0 ? c0.out - c0.in : Infinity;
        const shifted = r.cues.map((c) => ({ ...c, start: c.start - (c0?.in ?? 0), end: Math.min(len, c.end - (c0?.in ?? 0)) })).filter((c) => c.end > 0 && c.start < len).map((c) => ({ ...c, start: Math.max(0, c.start) }));
        setCues(shifted);
        toast.success(t('subs.ready', { n: shifted.length }));
      })
        .catch(() => toast.error(t('errors.generic')));
    } else if (job.status === 'failed' || job.status === 'canceled') {
      setJobId(null);
      toast.error(job.error || t('errors.generic'));
    }
  }, [job, jobId, t]);

  // preview: draw the overlays on a transparent canvas above the video, every frame
  React.useEffect(() => {
    let raf = 0;
    const tick = () => {
      const v = videoRef.current, c = canvasRef.current;
      if (v && c) {
        const w = v.clientWidth, h = v.clientHeight;
        if (c.width !== w * 2 || c.height !== h * 2) { c.width = w * 2; c.height = h * 2; }
        const ctx = c.getContext('2d')!;
        ctx.clearRect(0, 0, c.width, c.height);
        const cl = clips[active];
        const at = cl ? toOutput(clips, active, v.currentTime) : 0;
        drawOverlays(ctx, c.width, c.height, at, cues, style, layers);
        setNow(at);
        // end of this clip → the next one (or stop at the end)
        if (cl && !v.paused && !switchingRef.current && v.currentTime >= cl.out - 0.03) {
          if (active < clips.length - 1) { switchingRef.current = true; pendingRef.current = { local: clips[active + 1].in, play: true }; setActive(active + 1); }
          else v.pause();
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [cues, style, layers, clips, active]);

  // preview sound: the video's own volume, and the music follows the video (play, pause, seek)
  React.useEffect(() => { if (videoRef.current) videoRef.current.volume = sourceVol; }, [sourceVol, active]);
  React.useEffect(() => { if (musicRef.current) musicRef.current.volume = musicVol; }, [musicVol, music]);
  const syncMusic = React.useCallback(() => {
    const v = videoRef.current, m = musicRef.current;
    if (!v || !m) return;
    const d = Number.isFinite(m.duration) && m.duration > 0 ? m.duration : Infinity;
    const at = clipsRef.current[active] ? toOutput(clipsRef.current, active, v.currentTime) : 0;
    m.currentTime = d === Infinity ? at : at % d;
    if (v.paused) m.pause(); else void m.play().catch(() => undefined);
  }, [active]);

  if (!on) return <div className="mx-auto max-w-3xl p-6 t-body text-text-muted" data-testid="editor-soon">{t('soon')}</div>;

  const onLoaded = () => {
    const v = videoRef.current; if (!v || !clip) return;
    const d = v.duration;
    if (Number.isFinite(d) && d > 0 && Math.abs(d - clip.duration) > 0.05) {
      setClips((cs) => cs.map((c) => (c.id === clip.id ? { ...c, duration: d, out: c.out > d || c.out <= c.in ? d : c.out } : c)));
    }
    v.volume = sourceVol;
    const p = pendingRef.current;
    pendingRef.current = null;
    switchingRef.current = false;
    v.currentTime = p ? p.local : clip.in;
    if (p?.play) void v.play().catch(() => undefined);
  };
  /** go to an output time: the right clip, the right moment in it */
  const seek = (at: number, play?: boolean) => {
    const v = videoRef.current; if (!v || !clips.length) return;
    const { index, local } = locate(clips, at);
    const keepPlaying = play ?? !v.paused;
    if (index === active) { v.currentTime = local; if (keepPlaying && v.paused) void v.play(); }
    else { pendingRef.current = { local, play: keepPlaying }; switchingRef.current = true; setActive(index); }
    setNow(at);
  };
  const toggle = () => {
    const v = videoRef.current; if (!v || !clip) return;
    if (!v.paused) { v.pause(); return; }
    if (now >= total - 0.05) seek(0, true);
    else if (v.currentTime < clip.in || v.currentTime >= clip.out - 0.03) seek(toOutput(clips, active, clip.in), true);
    else void v.play();
  };
  const addClip = async (r: RefItem, replaceAll = false) => {
    const d = await probeDuration(media(r.url), r.durationSec);
    const c: Clip = { id: crypto.randomUUID(), ref: r, duration: d, in: 0, out: d };
    if (replaceAll) { setClips([c]); setActive(0); setCues([]); setLayers([]); setLastExport(null); setNow(0); }
    else setClips((cs) => [...cs, c]);
  };
  const setClipRange = (id: string, a: number, b: number) => setClips((cs) => cs.map((c) => (c.id === id ? { ...c, in: Math.min(a, b - 0.2), out: Math.max(b, a + 0.2) } : c)));
  const moveClip = (i: number, to: number) => { setClips((cs) => move(cs, i, to)); setActive(to); };
  const removeClip = (i: number) => { setClips((cs) => cs.filter((_, j) => j !== i)); setActive(0); };
  const selectClip = (i: number) => { if (i === active) return; pendingRef.current = { local: clips[i].in, play: false }; switchingRef.current = true; setActive(i); };

  const autoSubs = async () => {
    if (!first) return;
    try {
      // subtitles run on the server, which only accepts the customer's own files: a sample is copied now
      // (through the normal upload checks), and the clip keeps its trim and text
      let ref = first.ref;
      if (isUnsavedSample(ref)) {
        const a = await upload.mutateAsync(await sampleFile(ref));
        ref = { ...assetRef(a), name: ref.name ?? a.name, thumbUrl: a.thumbUrl ?? ref.thumbUrl, sampleOf: ref.url };
        const saved = ref;
        setClips((cs) => cs.map((c) => (c.id === first.id ? { ...c, ref: saved } : c)));
      }
      const g = await create.mutateAsync({ tool: 'edit.subtitles', prompt: '', params: { model: 'eleven-scribe', duration: Math.max(1, sec), language: lang }, inputs: [toInput(ref)] });
      setJobId(g.id);
      toast.message(t('subs.started'));
    } catch (e) {
      if (!(e instanceof ApiClientError && e.code === 'insufficient_credits')) toast.error(e instanceof ApiClientError ? e.message : t('errors.generic'));
    }
  };

  const setCue = (i: number, patch: Partial<Cue>) => setCues((cs) => cs.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  const addCue = () => setCues((cs) => cleanCues([...cs, { start: now, end: Math.min(now + 2, total || now + 2), text: t('subs.newLine') }], total || Infinity));
  const addLayer = () => setLayers((ls) => [...ls, { id: crypto.randomUUID(), text: t('layers.sample'), font: 'Lalezar', size: 9, color: '#ffffff', x: 50, y: 18, start: 0, end: total, bold: true }]);
  const setLayer = (id: string, patch: Partial<TextLayer>) => setLayers((ls) => ls.map((l) => (l.id === id ? { ...l, ...patch } : l)));

  const doExport = async () => {
    if (!clips.length) return;
    const ac = new AbortController();
    abortRef.current = ac;
    setExporting(0);
    try {
      const { blob, ext } = await exportVideo(clips.map((c) => ({ src: media(c.ref.url), in: c.in, out: c.out })), {
        cues: cleanCues(cues, total), style, layers, frame, sourceVolume: sourceVol,
        music: music ? { src: media(music.url), volume: musicVol } : null, onProgress: setExporting, signal: ac.signal,
      });
      save(blob, `vinom-edit.${ext}`);
      setLastExport({ blob, ext });
      toast.success(t('export.done'));
    } catch (e) {
      const m = (e as Error).message;
      if (m !== 'aborted') toast.error(m === 'recorder_unsupported' ? t('export.unsupported') : m === 'video_load_failed' ? t('errors.clipLoad') : m === 'music_load_failed' ? t('errors.musicLoad') : t('errors.export'));
    } finally { setExporting(null); abortRef.current = null; }
  };

  const saveToLibrary = async () => {
    if (!lastExport) return;
    try {
      await upload.mutateAsync(new File([lastExport.blob], `vinom-edit-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.${lastExport.ext}`, { type: lastExport.blob.type }));
      setLastExport({ ...lastExport, saved: true });
      toast.success(t('export.saved'));
    } catch (e) { toast.error(e instanceof Error ? e.message : t('errors.generic')); }
  };

  const ratio = frame === 'original' ? null : frameRatio(frame, 1, 1);
  const arabicFonts = fonts.filter((f) => f.script === 'arabic');
  const subBusy = !!jobId || create.isPending;
  const canRecord = typeof window !== 'undefined' && !!recorderMime();

  return (
    <div className="mx-auto w-full max-w-[1200px] space-y-5 px-3 py-6 sm:px-6" data-testid="video-editor">
      <link rel="stylesheet" href={FONTS_CSS} />
      <header>
        <h1 className="t-display-m text-text">{t('title')}</h1>
        <p className="mt-1 max-w-2xl t-body text-text-muted">{t('subtitle')}</p>
      </header>

      <SourcePicker value={first?.ref ?? null} onChange={(r) => { if (r) void addClip(r, true); else { setClips([]); setCues([]); setLayers([]); setLastExport(null); } }} kind="video" label={t('source')} testId="editor-source" keepSamples={samplesDirect} />

      {clip ? (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
          <section className="space-y-3">
            <div className={cn('relative mx-auto max-w-full overflow-hidden rounded-lg bg-black', !ratio && 'w-fit')}
              style={ratio ? { aspectRatio: String(ratio), width: `min(100%, calc(60vh * ${ratio}))` } : undefined} data-testid="editor-stage">
              <video key={clip.id} ref={videoRef} src={media(clip.ref.url)} crossOrigin="anonymous" playsInline onLoadedMetadata={onLoaded}
                onPlay={() => { setPlaying(true); syncMusic(); }} onPause={() => { setPlaying(false); syncMusic(); }} onSeeked={syncMusic}
                className={ratio ? 'absolute inset-0 size-full object-cover' : 'block max-h-[60vh] max-w-full'} data-testid="editor-video" />
              {music ? <audio ref={musicRef} src={media(music.url)} crossOrigin="anonymous" loop preload="auto" className="hidden" /> : null}
              <canvas ref={canvasRef} aria-hidden className="pointer-events-none absolute inset-0 size-full" data-testid="editor-overlay" />
            </div>
            <div className="flex items-center gap-3">
              <Button size="icon" onClick={toggle} aria-label={playing ? t('pause') : t('play')} data-testid="editor-play">{playing ? <Pause /> : <Play />}</Button>
              <span className="w-28 font-mono t-caption text-text-muted" dir="ltr">{fmt(now)} / {fmt(total)}</span>
              <Slider min={0} max={Math.max(0.1, total)} step={0.1} value={[Math.min(now, total)]} onValueChange={(v) => seek(v[0])} aria-label={t('seek')} data-testid="editor-seek" />
            </div>
            <div className="rounded-lg border border-line bg-surface-1 p-3">
              <p className="mb-2 flex justify-between t-caption text-text-muted"><span>{clips.length > 1 ? t('clips.trim', { n: active + 1 }) : t('trim')}</span><span dir="ltr">{fmt(clip.in)} – {fmt(clip.out)}</span></p>
              <Slider min={0} max={Math.max(0.1, clip.duration)} step={0.1} value={[clip.in, clip.out]} onValueChange={(v) => setClipRange(clip.id, v[0], v[1])} aria-label={t('trim')} data-testid="editor-trim" />
            </div>

            <section className="space-y-2 rounded-lg border border-line bg-surface-1 p-3" aria-labelledby="clips-title" data-testid="editor-clips">
              <h2 id="clips-title" className="flex items-center gap-2 t-label text-text"><Clapperboard className="size-4" />{t('clips.title')}</h2>
              <ol className="space-y-1.5">
                {clips.map((c, i) => (
                  <li key={c.id} className={cn('flex items-center gap-2 rounded-md border p-1.5', i === active ? 'border-text bg-surface-2' : 'border-line')} data-testid="editor-clip">
                    <button type="button" onClick={() => selectClip(i)} className="flex min-w-0 flex-1 items-center gap-2 text-start" aria-current={i === active}>
                      <span className="grid size-6 shrink-0 place-items-center rounded-full bg-surface-3 font-mono t-caption text-text">{i + 1}</span>
                      <span className="truncate t-caption text-text" dir="ltr">{c.ref.name ?? t('clips.untitled')}</span>
                      <span className="ms-auto shrink-0 font-mono t-caption text-text-muted" dir="ltr">{fmt(c.out - c.in)}</span>
                    </button>
                    <button type="button" className="grid size-7 place-items-center rounded hover:bg-surface-3 disabled:opacity-30" disabled={i === 0} onClick={() => moveClip(i, i - 1)} aria-label={t('clips.earlier')} data-testid="editor-clip-earlier"><ArrowUp className="size-3.5" /></button>
                    <button type="button" className="grid size-7 place-items-center rounded hover:bg-surface-3 disabled:opacity-30" disabled={i === clips.length - 1} onClick={() => moveClip(i, i + 1)} aria-label={t('clips.later')}><ArrowDown className="size-3.5" /></button>
                    <button type="button" className="grid size-7 place-items-center rounded hover:bg-surface-3 disabled:opacity-30" disabled={clips.length < 2} onClick={() => removeClip(i)} aria-label={t('clips.delete')}><Trash2 className="size-3.5" /></button>
                  </li>
                ))}
              </ol>
              <MediaPickerPopover kind="video" onPick={(r) => void addClip(r)}>
                <Button variant="outline" size="sm" data-testid="editor-add-clip"><Plus />{t('clips.add')}</Button>
              </MediaPickerPopover>
            </section>
            <div className="flex flex-wrap gap-2">
              {exporting === null ? (
                <Button variant="primary" onClick={doExport} disabled={!total || !canRecord} data-testid="editor-export"><Download />{t('export.video')}</Button>
              ) : (
                <div className="flex min-w-64 flex-1 items-center gap-3" data-testid="editor-exporting">
                  <Progress value={exporting * 100} className="flex-1" />
                  <Button variant="ghost" size="sm" onClick={() => abortRef.current?.abort()}>{t('export.cancel')}</Button>
                </div>
              )}
              <Button variant="outline" onClick={() => save(new Blob([toSrt(cleanCues(cues, total))], { type: 'text/plain' }), 'vinom-subtitles.srt')} disabled={!cues.length}><FileText />SRT</Button>
              <Button variant="outline" onClick={() => save(new Blob([toVtt(cleanCues(cues, total))], { type: 'text/vtt' }), 'vinom-subtitles.vtt')} disabled={!cues.length}><FileText />VTT</Button>
            </div>
            <p className="t-caption text-text-muted">{canRecord ? t('export.note') : t('export.unsupported')}</p>
            {lastExport ? (
              lastExport.blob.size <= LIBRARY_MAX_BYTES ? (
                <Button variant="outline" size="sm" onClick={saveToLibrary} disabled={upload.isPending || lastExport.saved} data-testid="editor-save-library">
                  {upload.isPending ? <Loader2 className="animate-spin" /> : <FolderPlus />}{lastExport.saved ? t('export.savedShort') : t('export.save')}
                </Button>
              ) : <p className="t-caption text-text-muted" data-testid="editor-too-big">{t('export.tooBig')}</p>
            ) : null}

            <section className="space-y-3 rounded-lg border border-line bg-surface-1 p-3" aria-labelledby="frame-title">
              <h2 id="frame-title" className="flex items-center gap-2 t-label text-text"><FrameIcon className="size-4" />{t('frame.title')}</h2>
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-labelledby="frame-title">
                {FRAMES.map((f) => (
                  <button key={f} type="button" role="radio" aria-checked={frame === f} onClick={() => setFrame(f)} data-testid={`editor-frame-${f}`}
                    className={cn('rounded-md border px-3 py-1.5 t-caption', frame === f ? 'border-text bg-surface-2 text-text' : 'border-line text-text-muted hover:text-text')}>
                    {t(`frame.${f}`)}
                  </button>
                ))}
              </div>
              {frame !== 'original' ? <p className="t-caption text-text-muted">{t('frame.note')}</p> : null}
            </section>

            <section className="space-y-3 rounded-lg border border-line bg-surface-1 p-3" aria-labelledby="music-title">
              <h2 id="music-title" className="flex items-center gap-2 t-label text-text"><Music className="size-4" />{t('music.title')}</h2>
              <SourcePicker value={music} onChange={(r) => setMusic(r)} kind="audio" testId="editor-music" />
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block t-caption text-text-muted">{t('music.videoVolume')}<Slider className="mt-2" min={0} max={1} step={0.05} value={[sourceVol]} onValueChange={(v) => setSourceVol(v[0])} /></label>
                {music ? <label className="block t-caption text-text-muted">{t('music.volume')}<Slider className="mt-2" min={0} max={1} step={0.05} value={[musicVol]} onValueChange={(v) => setMusicVol(v[0])} /></label> : null}
              </div>
              <p className="t-caption text-text-muted">{t('music.note')}</p>
            </section>
          </section>

          <aside className="space-y-4">
            <section className="space-y-3 rounded-lg border border-line bg-surface-1 p-3" aria-labelledby="subs-title">
              <h2 id="subs-title" className="flex items-center gap-2 t-label text-text"><Captions className="size-4" />{t('subs.title')}</h2>
              <div className="flex flex-wrap items-center gap-2">
                {(['ar', 'en', 'auto'] as Lang[]).map((l) => (
                  <button key={l} type="button" onClick={() => setLang(l)} aria-pressed={lang === l} className={cn('rounded-md border px-2.5 py-1 t-caption', lang === l ? 'border-text bg-surface-2 text-text' : 'border-line text-text-muted')}>{t(`subs.lang.${l}`)}</button>
                ))}
              </div>
              <Button onClick={autoSubs} disabled={subBusy || !!quoteErr || !quote || (me ? me.wallet.balance < (quote?.total ?? 0) : false)} className="w-full" data-testid="editor-auto-subs">
                {subBusy ? <Loader2 className="animate-spin" /> : <Captions />}{t('subs.auto')}{quote ? <span className="ms-1 font-mono">✦ {quote.total}</span> : null}
              </Button>
              {clips.length > 1 ? <p className="t-caption text-text-muted">{t('subs.firstClip')}</p> : null}
              {quoteErr?.code === 'unknown_model' ? <p className="t-caption text-text-muted">{t('subs.soon')}</p> : null}
              {me && quote && me.wallet.balance < quote.total && canPay ? <button type="button" className="t-caption text-ember-ink underline" onClick={() => openModal('topup', { needed: quote.total, balance: me.wallet.balance })}>{t('subs.topup')}</button> : null}
              {job ? <Progress value={job.progress} /> : null}

              <div className="grid grid-cols-2 gap-2">
                <label className="col-span-2 block t-caption text-text-muted">{t('style.font')}
                  <select value={style.font} onChange={(e) => setStyle({ ...style, font: e.target.value })} className="mt-1 h-9 w-full rounded-md border border-line bg-surface-2 px-2 text-text" data-testid="editor-sub-font">
                    {arabicFonts.map((f) => <option key={f.id} value={f.family}>{f.family}</option>)}
                  </select>
                </label>
                <label className="block t-caption text-text-muted">{t('style.size')}<Slider className="mt-2" min={3} max={10} step={0.5} value={[style.size]} onValueChange={(v) => setStyle({ ...style, size: v[0] })} /></label>
                <label className="block t-caption text-text-muted">{t('style.position')}<Slider className="mt-2" min={10} max={94} step={1} value={[style.y]} onValueChange={(v) => setStyle({ ...style, y: v[0] })} /></label>
                <label className="flex items-center gap-2 t-caption text-text-muted"><input type="color" value={style.color} onChange={(e) => setStyle({ ...style, color: e.target.value })} className="size-7 rounded" />{t('style.color')}</label>
                <label className="flex items-center gap-2 t-caption text-text-muted"><Switch checked={style.box} onCheckedChange={(b) => setStyle({ ...style, box: b })} />{t('style.box')}</label>
              </div>

              <div className="max-h-72 space-y-2 overflow-y-auto pe-1" data-testid="editor-cues">
                {cues.map((c, i) => (
                  <div key={i} className={cn('rounded-md border p-2', now >= c.start && now < c.end ? 'border-ember' : 'border-line')}>
                    <div className="mb-1 flex items-center gap-1 font-mono t-caption text-text-muted" dir="ltr">
                      <Input type="number" step={0.1} value={c.start} onChange={(e) => setCue(i, { start: Number(e.target.value) })} className="h-7 w-20 px-1" aria-label={t('subs.start')} />
                      →
                      <Input type="number" step={0.1} value={c.end} onChange={(e) => setCue(i, { end: Number(e.target.value) })} className="h-7 w-20 px-1" aria-label={t('subs.end')} />
                      <button type="button" className="ms-auto grid size-7 place-items-center rounded hover:bg-surface-2" onClick={() => setCues((cs) => cs.filter((_, j) => j !== i))} aria-label={t('subs.delete')}><Trash2 className="size-3.5" /></button>
                    </div>
                    <Input value={c.text} onChange={(e) => setCue(i, { text: e.target.value })} onFocus={() => seek(c.start)} dir="auto" className="h-8" />
                  </div>
                ))}
              </div>
              <Button variant="outline" size="sm" onClick={addCue} disabled={!total} data-testid="editor-add-cue"><Plus />{t('subs.add')}</Button>
            </section>

            <section className="space-y-3 rounded-lg border border-line bg-surface-1 p-3" aria-labelledby="layers-title">
              <h2 id="layers-title" className="flex items-center gap-2 t-label text-text"><Type className="size-4" />{t('layers.title')}</h2>
              {layers.map((l) => (
                <div key={l.id} className="space-y-2 rounded-md border border-line p-2" data-testid="editor-layer">
                  <div className="flex gap-2">
                    <Input value={l.text} onChange={(e) => setLayer(l.id, { text: e.target.value })} dir="auto" className="h-8" />
                    <button type="button" className="grid size-8 shrink-0 place-items-center rounded hover:bg-surface-2" onClick={() => setLayers((ls) => ls.filter((x) => x.id !== l.id))} aria-label={t('layers.delete')}><Trash2 className="size-3.5" /></button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <select value={l.font} onChange={(e) => setLayer(l.id, { font: e.target.value })} className="h-8 rounded-md border border-line bg-surface-2 px-2 t-caption text-text">
                      {fonts.map((f) => <option key={f.id} value={f.family}>{f.family}</option>)}
                    </select>
                    <label className="flex items-center gap-2 t-caption text-text-muted"><input type="color" value={l.color} onChange={(e) => setLayer(l.id, { color: e.target.value })} className="size-7 rounded" />{t('style.color')}</label>
                    <label className="block t-caption text-text-muted">{t('style.size')}<Slider className="mt-2" min={3} max={20} step={0.5} value={[l.size]} onValueChange={(v) => setLayer(l.id, { size: v[0] })} /></label>
                    <label className="block t-caption text-text-muted">{t('style.position')}<Slider className="mt-2" min={5} max={95} step={1} value={[l.y]} onValueChange={(v) => setLayer(l.id, { y: v[0] })} /></label>
                    <label className="col-span-2 block t-caption text-text-muted"><span className="flex justify-between"><span>{t('layers.when')}</span><span dir="ltr">{fmt(l.start)} – {fmt(l.end)}</span></span>
                      <Slider className="mt-2" min={0} max={Math.max(0.1, total)} step={0.1} value={[l.start, Math.min(l.end, total)]} onValueChange={(v) => setLayer(l.id, { start: v[0], end: v[1] })} />
                    </label>
                  </div>
                </div>
              ))}
              <Button variant="outline" size="sm" onClick={addLayer} disabled={!total} data-testid="editor-add-layer"><Plus />{t('layers.add')}</Button>
            </section>
          </aside>
        </div>
      ) : null}
    </div>
  );
}
