'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { AnimatePresence, motion } from 'motion/react';
import { CheckCircle2, ImageOff, ImagePlus, Loader2, Pause, Play, Plus, X, AlertCircle, Music } from 'lucide-react';
import { toast } from 'sonner';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/menu';
import { PillTabs } from '@/components/ui/tabs';
import { useAssets, useUploadAsset } from '@/lib/api/hooks';
import { cn, fmtDuration } from '@/lib/utils';
import { StillThumb } from '@/components/ui/still-thumb';
import type { Asset, MediaKind } from '@/lib/types';
import { useAppealAction } from '@/components/feedback/appeal-action';

export interface RefItem { id: string; url: string; kind: MediaKind; name?: string; thumbUrl?: string; width?: number; height?: number; durationSec?: number; /** library file this item is (sent as `asset:<id>`) */ assetId?: string; /** the demo sample this item was copied from */ sampleOf?: string }

/** A library file as a studio input. */
export const assetRef = (a: Asset): RefItem => ({ id: a.id, assetId: a.id, url: a.url, kind: a.kind, name: a.name, thumbUrl: a.thumbUrl, width: a.width, height: a.height, durationSec: a.durationSec });

/** What a studio sends for an input: the library reference when there is one (signed links expire and are not trusted). */
export const inputUrl = (r: RefItem) => (r.assetId ? `asset:${r.assetId}` : r.url.startsWith('data:') ? `asset:${r.id}` : r.url);

/**
 * Upload media popover: tabs "Uploads" / "Image generations" (video / audio generations for those kinds) with a
 * "Check eligibility" action on each picture or video. Audio is a list: name, length, play, use.
 * Eligibility (demo): images ≥ 300px on the short side; videos 1–10 s.
 */
export function MediaPickerPopover({ kind = 'image', onPick, children, align = 'start' }: { kind?: MediaKind; onPick: (r: RefItem) => void; children: React.ReactNode; align?: 'start' | 'end' | 'center' }) {
  const t = useTranslations('studio');
  const [tab, setTab] = React.useState<'uploads' | 'generations'>('uploads');
  const [open, setOpen] = React.useState(false);
  const uploads = useAssets({ kind, source: 'upload', limit: 30 });
  const gens = useAssets({ kind, source: 'generation', limit: 30 });
  const upload = useUploadAsset();
  const appeal = useAppealAction();
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [checked, setChecked] = React.useState<Record<string, boolean | 'checking'>>({});
  const eligible = (r: RefItem) => (r.kind === 'video' ? (r.durationSec ?? 5) >= 1 && (r.durationSec ?? 5) <= 10 : Math.min(r.width ?? 1024, r.height ?? 1024) >= 300);
  const check = (r: RefItem) => {
    setChecked((c) => ({ ...c, [r.id]: 'checking' }));
    setTimeout(() => setChecked((c) => ({ ...c, [r.id]: eligible(r) })), 600);
  };
  const items: RefItem[] = tab === 'uploads'
    ? (uploads.data?.items ?? []).map(assetRef)
    : (gens.data?.items ?? []).map(assetRef);
  const onFile = async (f?: File) => {
    if (!f) return;
    try {
      const a = await upload.mutateAsync(f);
      onPick(assetRef(a));
      setOpen(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('toast.error'), { action: appeal(e) });
    }
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent align={align} className="w-[min(92vw,380px)] p-3">
        <PillTabs value={tab} onChange={setTab} items={[{ value: 'uploads', label: t('uploads') }, { value: 'generations', label: kind === 'video' ? t('videoGenerations') : kind === 'audio' ? t('audioGenerations') : t('imageGenerations') }]} />
        <button type="button" onClick={() => inputRef.current?.click()} className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-md border border-dashed border-line t-label text-text-muted hover:bg-surface-2 hover:text-text">
          {upload.isPending ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}{t('uploadNew')}
        </button>
        <input ref={inputRef} type="file" hidden accept={kind === 'video' ? 'video/*' : kind === 'audio' ? 'audio/*' : 'image/*'} onChange={(e) => onFile(e.target.files?.[0])} />
        {kind === 'audio' ? (
          <ul className="mt-3 max-h-72 space-y-1.5 overflow-y-auto" data-testid="audio-pick-list">
            {items.length === 0 && <li className="py-6 text-center t-caption text-text-muted">{t('noMedia')}</li>}
            {items.map((r) => <AudioRow key={r.id} r={r} onUse={() => { onPick(r); setOpen(false); }} />)}
          </ul>
        ) : (
        <div className="mt-3 grid max-h-72 grid-cols-3 gap-2 overflow-y-auto">
          {items.length === 0 && <p className="col-span-3 py-6 text-center t-caption text-text-muted">{t('noMedia')}</p>}
          {items.map((r) => {
            const c = checked[r.id];
            return (
              <div key={r.id} className="group relative aspect-square overflow-hidden rounded-sm bg-surface-2">
                <button type="button" onClick={() => { onPick(r); setOpen(false); }} className="size-full" aria-label={t('useThis')}>
                  <StillThumb kind={r.kind === 'video' ? 'video' : 'image'} url={r.url} thumbUrl={r.thumbUrl} className="size-full" />
                </button>
                <button type="button" onClick={() => check(r)} className="absolute inset-x-1 bottom-1 flex h-6 items-center justify-center gap-1 rounded-[6px] bg-scrim text-[10px] font-semibold text-bone backdrop-blur">
                  {c === 'checking' ? <Loader2 className="size-3 animate-spin" /> : c === true ? <><CheckCircle2 className="size-3 text-success" />{t('eligible')}</> : c === false ? <><AlertCircle className="size-3 text-danger" />{t('notEligible')}</> : t('checkEligibility')}
                </button>
              </div>
            );
          })}
        </div>
        )}
      </PopoverContent>
    </Popover>
  );
}

/** One sound in the picker: play / pause (one at a time), its name and length, and "Use". */
function AudioRow({ r, onUse }: { r: RefItem; onUse: () => void }) {
  const t = useTranslations('studio');
  const ref = React.useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = React.useState(false);
  const [dur, setDur] = React.useState<number | undefined>(r.durationSec);
  const [failed, setFailed] = React.useState(false);
  const toggle = () => {
    const a = ref.current; if (!a) return;
    if (!a.paused) { a.pause(); return; }
    document.querySelectorAll<HTMLAudioElement>('audio[data-pick-audio]').forEach((x) => { if (x !== a) x.pause(); });
    void a.play().catch(() => setFailed(true));
  };
  return (
    <li className="flex items-center gap-2 rounded-md border border-line bg-surface-2 p-1.5" data-testid="audio-pick">
      <audio ref={ref} src={r.url} preload="metadata" data-pick-audio onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)}
        onLoadedMetadata={(e) => { const d = e.currentTarget.duration; if (Number.isFinite(d) && d > 0) setDur(d); }} onError={() => setFailed(true)} />
      <button type="button" onClick={toggle} disabled={failed} className="grid size-11 shrink-0 place-items-center rounded-full bg-surface-3 text-text hover:brightness-110 disabled:opacity-40"
        aria-label={playing ? t('audioPause') : t('audioPlay')} data-testid="audio-pick-play">
        {playing ? <Pause className="size-4" /> : <Play className="size-4" />}
      </button>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5 truncate t-label text-text" dir="auto"><Music className="size-3.5 shrink-0 text-text-muted" /><span className="truncate">{r.name || t('source.untitled')}</span></div>
        <div className="t-caption font-mono text-text-muted" dir="ltr">{failed ? t('audioUnplayable') : dur ? fmtDuration(dur) : '—'}</div>
      </div>
      <button type="button" onClick={onUse} className="h-11 shrink-0 rounded-md bg-text px-3 t-label text-ink hover:brightness-110" data-testid="audio-pick-use">{t('useThis')}</button>
    </li>
  );
}

/**
 * Reference images: up to `max`, drag & drop, paste from clipboard (Ctrl/⌘+V), or pick from assets.
 */
export function ReferenceUploader({ value, onChange, max = 4, kind = 'image', label, compact }: { value: RefItem[]; onChange: (v: RefItem[]) => void; max?: number; kind?: MediaKind; label?: string; compact?: boolean }) {
  const t = useTranslations('studio');
  const upload = useUploadAsset();
  const appeal = useAppealAction();
  const [drag, setDrag] = React.useState(false);
  const add = React.useCallback((r: RefItem) => onChange([...value.filter((x) => x.id !== r.id), r].slice(0, max)), [value, onChange, max]);
  const onFiles = React.useCallback(async (files: FileList | File[]) => {
    for (const f of Array.from(files).slice(0, max - value.length)) {
      if (!f.type.startsWith(kind)) { toast.error(t('wrongType')); continue; }
      try {
        const a = await upload.mutateAsync(f);
        add(assetRef(a));
      } catch (e) { toast.error(e instanceof Error ? e.message : t('toast.error'), { action: appeal(e) }); }
    }
  }, [add, kind, max, upload, value.length, t, appeal]);

  // paste from clipboard while the studio is focused
  React.useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const files = [...(e.clipboardData?.files ?? [])].filter((f) => f.type.startsWith(kind));
      if (files.length && value.length < max) { e.preventDefault(); onFiles(files); toast.success(t('pasted')); }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [kind, max, onFiles, value.length, t]);

  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => { e.preventDefault(); setDrag(false); onFiles(e.dataTransfer.files); }}
      className={cn('rounded-md transition-colors', drag && 'bg-ultra-soft ring-2 ring-ultra')}
      data-testid="reference-uploader"
    >
      {label ? <div className="mb-2 flex items-center justify-between t-label text-text-muted"><span>{label}</span><span className="t-caption" dir="ltr">{value.length}/{max}</span></div> : null}
      <div className={cn('grid gap-2', compact ? 'grid-cols-4' : 'grid-cols-4')}>
        <AnimatePresence initial={false}>
          {value.map((r) => (
            <motion.div key={r.id} layout initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} className="group relative aspect-square overflow-hidden rounded-sm bg-surface-3">
              <RefPreview r={r} alt={r.name ?? ''} />
              <button type="button" onClick={() => onChange(value.filter((x) => x.id !== r.id))} className="absolute end-1 top-1 grid size-6 place-items-center rounded-full bg-scrim text-bone opacity-100 backdrop-blur sm:opacity-0 sm:group-hover:opacity-100" aria-label={t('removeRef')}>
                <X className="size-3.5" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
        {value.length < max && (
          <MediaPickerPopover kind={kind} onPick={add}>
            <button type="button" className="grid aspect-square place-items-center rounded-sm border border-dashed border-line text-text-muted hover:bg-surface-3 hover:text-text" aria-label={t('addRef')} data-testid="add-reference">
              {upload.isPending ? <Loader2 className="size-5 animate-spin" /> : <ImagePlus className="size-5" />}
            </button>
          </MediaPickerPopover>
        )}
      </div>
      {!compact && <p className="mt-2 t-caption text-text-muted">{t('refHint', { n: max })}</p>}
    </div>
  );
}

/** Preview of a chosen input: the whole frame (contain) over a soft blurred fill, a spinner while it loads, and a clear fallback if the file cannot be shown. */
export function RefPreview({ r, alt }: { r: RefItem; alt: string }) {
  const t = useTranslations('studio');
  const src = r.kind === 'video' ? r.url : r.thumbUrl || r.url;
  const [state, setState] = React.useState<'loading' | 'ok' | 'error'>('loading');
  React.useEffect(() => setState('loading'), [src]);
  if (!src || state === 'error') {
    return (
      <div className="grid size-full place-items-center content-center gap-1 p-2 text-center t-caption text-text-muted" data-testid="ref-preview-fallback">
        <ImageOff className="size-4" />
        <span className="line-clamp-1 max-w-full break-all">{r.name || t('previewUnavailable')}</span>
      </div>
    );
  }
  return (
    <div className="relative size-full" data-testid="ref-preview" data-state={state}>
      {r.kind === 'video' ? (
        <video src={src} poster={r.thumbUrl} muted playsInline preload="metadata" onLoadedData={() => setState('ok')} onError={() => setState('error')} className="size-full object-contain" />
      ) : (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt="" aria-hidden className="absolute inset-0 size-full scale-110 object-cover opacity-40 blur-md" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt={alt} onLoad={() => setState('ok')} onError={() => setState('error')} className="relative size-full object-contain" />
        </>
      )}
      {state === 'loading' && <span className="absolute inset-0 grid place-items-center"><Loader2 className="size-4 animate-spin text-text-muted" /></span>}
    </div>
  );
}

/** Single frame slot (Start / End frame, product image, character image…) */
export function FrameSlot({ value, onChange, label, kind = 'image', className }: { value: RefItem | null; onChange: (v: RefItem | null) => void; label: string; kind?: MediaKind; className?: string }) {
  const t = useTranslations('studio');
  return (
    <div className={cn('relative', className)}>
      {value ? (
        <div className="group relative aspect-video overflow-hidden rounded-md bg-surface-3">
          <RefPreview r={value} alt={label} />
          <span className="absolute start-1.5 top-1.5 rounded-[6px] bg-scrim px-1.5 py-0.5 text-[10px] font-semibold text-bone">{label}</span>
          <button type="button" onClick={() => onChange(null)} className="absolute end-1.5 top-1.5 grid size-6 place-items-center rounded-full bg-scrim text-bone" aria-label={t('removeRef')}><X className="size-3.5" /></button>
        </div>
      ) : (
        <MediaPickerPopover kind={kind} onPick={onChange}>
          <button type="button" className="flex aspect-video w-full flex-col items-center justify-center gap-1.5 rounded-md border border-dashed border-line t-caption text-text-muted hover:bg-surface-3 hover:text-text">
            <ImagePlus className="size-5" />{label}
          </button>
        </MediaPickerPopover>
      )}
    </div>
  );
}
