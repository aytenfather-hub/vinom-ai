'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { Captions, Download, FileText, Loader2, Pause, Play, Plus, Trash2, Type } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Progress, Slider, Switch } from '@/components/ui/controls';
import { SourcePicker } from '@/components/edit/source-picker';
import { toInput, useMediaMeta } from '@/components/edit/media-utils';
import type { RefItem } from '@/components/studio/reference-uploader';
import { api, ApiClientError } from '@/lib/api/client';
import { useFeature } from '@/lib/api/catalog';
import { useCostPreview, useCreateGeneration, useGenerations, useMe } from '@/lib/api/hooks';
import { useUi } from '@/lib/stores/ui';
import { fonts, FONTS_CSS } from '@/lib/fonts/catalog';
import { cleanCues, toSrt, toVtt, type Cue } from '@/lib/subtitles/cues';
import { defaultSubStyle, drawOverlays, exportVideo, recorderMime, type SubStyle, type TextLayer } from '@/lib/subtitles/draw';
import { cn } from '@/lib/utils';

type Lang = 'ar' | 'en' | 'auto';
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}.${Math.floor((s % 1) * 10)}`;

function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** /app/editor — video editor v1 (flag `studio.video_editor`): trim, text layers, subtitles (auto Arabic via speech-to-text), export in the browser. */
export function VideoEditor() {
  const on = useFeature('studio.video_editor');
  const t = useTranslations('editor');
  const { data: me } = useMe();
  const openModal = useUi((s) => s.openModal);
  const create = useCreateGeneration();
  const [src, setSrc] = React.useState<RefItem | null>(null);
  const [duration, setDuration] = React.useState(0);
  const [trim, setTrim] = React.useState<[number, number]>([0, 0]);
  const [now, setNow] = React.useState(0);
  const [playing, setPlaying] = React.useState(false);
  const [cues, setCues] = React.useState<Cue[]>([]);
  const [style, setStyle] = React.useState<SubStyle>(defaultSubStyle);
  const [layers, setLayers] = React.useState<TextLayer[]>([]);
  const [lang, setLang] = React.useState<Lang>('ar');
  const [jobId, setJobId] = React.useState<string | null>(null);
  const [exporting, setExporting] = React.useState<number | null>(null);
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const abortRef = React.useRef<AbortController | null>(null);

  useMediaMeta(src, (m) => setSrc((s) => (s ? { ...s, ...m } : s)));
  const sec = Math.ceil(src?.durationSec ?? duration ?? 0);
  const { quote, error: quoteErr } = useCostPreview('edit.subtitles', { model: 'eleven-scribe', duration: Math.max(1, Math.min(600, sec || 1)), language: lang });
  const gens = useGenerations({ toolPrefix: 'edit.subtitles', limit: 10 });
  const job = jobId ? gens.data?.items.find((g) => g.id === jobId) : undefined;

  // a finished subtitles job → load its cues once
  React.useEffect(() => {
    if (!job || !jobId) return;
    if (job.status === 'succeeded') {
      setJobId(null);
      api<{ cues: Cue[] }>(`/api/editor/subtitles/${job.id}`).then((r) => { setCues(r.cues); toast.success(t('subs.ready', { n: r.cues.length })); })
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
        drawOverlays(ctx, c.width, c.height, v.currentTime, cues, style, layers);
        setNow(v.currentTime);
        if (!v.paused && v.currentTime >= trim[1] && trim[1] > 0) { v.pause(); v.currentTime = trim[0]; }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [cues, style, layers, trim]);

  if (!on) return <div className="mx-auto max-w-3xl p-6 t-body text-text-muted" data-testid="editor-soon">{t('soon')}</div>;

  const onLoaded = () => {
    const d = videoRef.current?.duration ?? 0;
    if (Number.isFinite(d) && d > 0) { setDuration(d); setTrim([0, d]); }
  };
  const toggle = () => {
    const v = videoRef.current; if (!v) return;
    if (v.paused) { if (v.currentTime < trim[0] || v.currentTime >= trim[1]) v.currentTime = trim[0]; void v.play(); } else v.pause();
  };

  const autoSubs = async () => {
    if (!src) return;
    try {
      const g = await create.mutateAsync({ tool: 'edit.subtitles', prompt: '', params: { model: 'eleven-scribe', duration: Math.max(1, sec), language: lang }, inputs: [toInput(src)] });
      setJobId(g.id);
      toast.message(t('subs.started'));
    } catch (e) {
      if (!(e instanceof ApiClientError && e.code === 'insufficient_credits')) toast.error(e instanceof ApiClientError ? e.message : t('errors.generic'));
    }
  };

  const setCue = (i: number, patch: Partial<Cue>) => setCues((cs) => cs.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  const addCue = () => setCues((cs) => cleanCues([...cs, { start: now, end: Math.min(now + 2, duration || now + 2), text: t('subs.newLine') }], duration || Infinity));
  const addLayer = () => setLayers((ls) => [...ls, { id: crypto.randomUUID(), text: t('layers.sample'), font: 'Lalezar', size: 9, color: '#ffffff', x: 50, y: 18, start: trim[0], end: trim[1] || duration, bold: true }]);
  const setLayer = (id: string, patch: Partial<TextLayer>) => setLayers((ls) => ls.map((l) => (l.id === id ? { ...l, ...patch } : l)));

  const doExport = async () => {
    if (!src) return;
    const ac = new AbortController();
    abortRef.current = ac;
    setExporting(0);
    try {
      const { blob, ext } = await exportVideo(src.url, { start: trim[0], end: trim[1], cues: cleanCues(cues, duration), style, layers, onProgress: setExporting, signal: ac.signal });
      save(blob, `vinom-edit.${ext}`);
      toast.success(t('export.done'));
    } catch (e) {
      if ((e as Error).message !== 'aborted') toast.error((e as Error).message === 'recorder_unsupported' ? t('export.unsupported') : t('errors.export'));
    } finally { setExporting(null); abortRef.current = null; }
  };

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

      <SourcePicker value={src} onChange={(r) => { setSrc(r); setCues([]); setLayers([]); setDuration(0); }} kind="video" label={t('source')} testId="editor-source" />

      {src ? (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
          <section className="space-y-3">
            <div className="relative mx-auto w-fit max-w-full overflow-hidden rounded-lg bg-black">
              <video ref={videoRef} src={src.url} crossOrigin="anonymous" playsInline onLoadedMetadata={onLoaded} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
                className="block max-h-[60vh] max-w-full" data-testid="editor-video" />
              <canvas ref={canvasRef} aria-hidden className="pointer-events-none absolute inset-0 size-full" data-testid="editor-overlay" />
            </div>
            <div className="flex items-center gap-3">
              <Button size="icon" onClick={toggle} aria-label={playing ? t('pause') : t('play')} data-testid="editor-play">{playing ? <Pause /> : <Play />}</Button>
              <span className="w-28 font-mono t-caption text-text-muted" dir="ltr">{fmt(now)} / {fmt(duration)}</span>
              <Slider min={0} max={Math.max(0.1, duration)} step={0.1} value={[now]} onValueChange={(v) => { if (videoRef.current) videoRef.current.currentTime = v[0]; }} aria-label={t('seek')} />
            </div>
            <div className="rounded-lg border border-line bg-surface-1 p-3">
              <p className="mb-2 flex justify-between t-caption text-text-muted"><span>{t('trim')}</span><span dir="ltr">{fmt(trim[0])} – {fmt(trim[1])}</span></p>
              <Slider min={0} max={Math.max(0.1, duration)} step={0.1} value={trim} onValueChange={(v) => setTrim([v[0], v[1]] as [number, number])} aria-label={t('trim')} data-testid="editor-trim" />
            </div>
            <div className="flex flex-wrap gap-2">
              {exporting === null ? (
                <Button variant="primary" onClick={doExport} disabled={!duration || !canRecord} data-testid="editor-export"><Download />{t('export.video')}</Button>
              ) : (
                <div className="flex min-w-64 flex-1 items-center gap-3" data-testid="editor-exporting">
                  <Progress value={exporting * 100} className="flex-1" />
                  <Button variant="ghost" size="sm" onClick={() => abortRef.current?.abort()}>{t('export.cancel')}</Button>
                </div>
              )}
              <Button variant="outline" onClick={() => save(new Blob([toSrt(cleanCues(cues, duration))], { type: 'text/plain' }), 'vinom-subtitles.srt')} disabled={!cues.length}><FileText />SRT</Button>
              <Button variant="outline" onClick={() => save(new Blob([toVtt(cleanCues(cues, duration))], { type: 'text/vtt' }), 'vinom-subtitles.vtt')} disabled={!cues.length}><FileText />VTT</Button>
            </div>
            <p className="t-caption text-text-muted">{canRecord ? t('export.note') : t('export.unsupported')}</p>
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
              {quoteErr?.code === 'unknown_model' ? <p className="t-caption text-text-muted">{t('subs.soon')}</p> : null}
              {me && quote && me.wallet.balance < quote.total ? <button type="button" className="t-caption text-ember-ink underline" onClick={() => openModal('topup', { needed: quote.total, balance: me.wallet.balance })}>{t('subs.topup')}</button> : null}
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
                    <Input value={c.text} onChange={(e) => setCue(i, { text: e.target.value })} onFocus={() => { if (videoRef.current) videoRef.current.currentTime = c.start; }} dir="auto" className="h-8" />
                  </div>
                ))}
              </div>
              <Button variant="outline" size="sm" onClick={addCue} disabled={!duration} data-testid="editor-add-cue"><Plus />{t('subs.add')}</Button>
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
                      <Slider className="mt-2" min={0} max={Math.max(0.1, duration)} step={0.1} value={[l.start, l.end]} onValueChange={(v) => setLayer(l.id, { start: v[0], end: v[1] })} />
                    </label>
                  </div>
                </div>
              ))}
              <Button variant="outline" size="sm" onClick={addLayer} disabled={!duration} data-testid="editor-add-layer"><Plus />{t('layers.add')}</Button>
            </section>
          </aside>
        </div>
      ) : null}
    </div>
  );
}
