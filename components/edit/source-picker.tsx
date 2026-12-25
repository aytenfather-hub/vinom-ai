'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { FileAudio, ImagePlus, Loader2, RefreshCw, Sparkles, Upload, X } from 'lucide-react';
import { toast } from 'sonner';
import { assetRef, MediaPickerPopover, type RefItem } from '@/components/studio/reference-uploader';
import { useUploadAsset } from '@/lib/api/hooks';
import { cn, fmtDuration } from '@/lib/utils';
import type { MediaKind } from '@/lib/types';
import { isUnsavedSample, sampleFile, sampleRefs } from './media-utils';
import { useAppealAction } from '@/components/feedback/appeal-action';

/**
 * Single source media input used by Edit tools, Dubbing and Voice clone:
 * drag & drop / upload / pick from assets & generations / "Try a sample".
 */
export function SourcePicker({ value, onChange, kind, label, className, testId = 'source-picker', samples: own, keepSamples = false }: {
  value: RefItem | null; onChange: (r: RefItem | null) => void; kind: MediaKind; label?: string; className?: string; testId?: string;
  /** demo sources for "Try a sample" (default: the generic samples of this kind) */
  samples?: RefItem[];
  /**
   * Use a sample as it is, without copying it into the library first. Only for tools that work in the browser
   * (the video editor): our own reviewed samples, so no upload and no safety scan are needed. The copy is made
   * later, only if a server step (e.g. subtitles) needs the file.
   */
  keepSamples?: boolean;
}) {
  const t = useTranslations('studio');
  const upload = useUploadAsset();
  const appeal = useAppealAction();
  const [drag, setDrag] = React.useState(false);
  const samples = React.useMemo(() => (own?.length ? own : sampleRefs(kind)), [kind, own]);
  const [saving, setSaving] = React.useState(false);
  const onChangeRef = React.useRef(onChange);
  React.useEffect(() => { onChangeRef.current = onChange; });

  // a sample (from "Try a sample" or a ?src= link) is copied into the user's library before it can be used:
  // the server only accepts the caller's own files ("Input media not found" otherwise)
  const pendingUrl = !keepSamples && isUnsavedSample(value) ? value.url : null;
  React.useEffect(() => {
    if (!pendingUrl || !value) return;
    let cancelled = false;
    setSaving(true);
    sampleFile(value)
      .then((f) => upload.mutateAsync(f))
      .then((a) => { if (!cancelled) onChangeRef.current({ ...assetRef(a), name: value.name ?? a.name, thumbUrl: a.thumbUrl ?? value.thumbUrl, sampleOf: value.url }); })
      .catch((e) => { if (!cancelled) { toast.error(e instanceof Error && e.message && !e.message.startsWith('sample ') ? e.message : t('toast.error')); onChangeRef.current(null); } })
      .finally(() => { if (!cancelled) setSaving(false); });
    return () => { cancelled = true; };
  }, [pendingUrl]); // eslint-disable-line react-hooks/exhaustive-deps

  const onFile = async (f?: File) => {
    if (!f) return;
    if (!f.type.startsWith(kind)) { toast.error(t('wrongType')); return; }
    try {
      const a = await upload.mutateAsync(f);
      onChange(assetRef(a));
    } catch (e) { toast.error(e instanceof Error ? e.message : t('toast.error'), { action: appeal(e) }); }
  };
  const trySample = () => {
    const cur = samples.findIndex((s) => s.url === (value?.sampleOf ?? value?.url));
    onChange(samples[(cur + 1) % samples.length]);
  };

  const meta = value ? [
    value.width && value.height ? `${value.width}×${value.height}` : null,
    value.durationSec ? fmtDuration(value.durationSec) : null,
  ].filter(Boolean).join(' · ') : '';

  return (
    <div
      className={cn('rounded-md transition-colors', drag && 'bg-ultra-soft ring-2 ring-ultra', className)}
      onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => { e.preventDefault(); setDrag(false); onFile(e.dataTransfer.files?.[0]); }}
      data-testid={testId}
    >
      {label ? <div className="mb-2 t-label text-text-muted">{label}</div> : null}
      {value ? (
        <div className="flex items-center gap-3 rounded-md border border-line bg-surface-3 p-2">
          <div className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-sm bg-surface-2">
            {value.kind === 'audio' ? <FileAudio className="size-6 text-text-muted" />
              : value.kind === 'video' ? <video src={value.url} poster={value.thumbUrl} muted playsInline preload="metadata" className="size-full object-cover" />
              // eslint-disable-next-line @next/next/no-img-element
              : <img src={value.thumbUrl ?? value.url} alt="" className="size-full object-cover" />}
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate t-label text-text" dir="ltr">{value.name ?? t('source.untitled')}</div>
            {meta ? <div className="t-caption font-mono text-text-muted" dir="ltr">{meta}</div> : null}
            {saving ? <div className="inline-flex items-center gap-1 t-caption text-text-muted" data-testid={`${testId}-saving`}><Loader2 className="size-3 animate-spin" />{t('source.saving')}</div> : null}
          </div>
          <MediaPickerPopover kind={kind} onPick={onChange} align="end">
            <button type="button" className="grid size-10 place-items-center rounded-sm text-text-muted hover:bg-surface-2 hover:text-text" aria-label={t('source.replace')}>
              <RefreshCw className="size-4" />
            </button>
          </MediaPickerPopover>
          <button type="button" onClick={() => onChange(null)} className="grid size-10 place-items-center rounded-sm text-text-muted hover:bg-surface-2 hover:text-text" aria-label={t('source.remove')} data-testid={`${testId}-remove`}>
            <X className="size-4" />
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-2 rounded-md border border-dashed border-line p-3">
          <div className="flex items-center gap-2 t-caption text-text-muted">
            {kind === 'audio' ? <FileAudio className="size-4" /> : <ImagePlus className="size-4" />}
            <span>{t(`source.hint.${kind}`)}</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <MediaPickerPopover kind={kind} onPick={onChange}>
              <button type="button" className="inline-flex h-10 items-center justify-center gap-1.5 rounded-md border border-line bg-surface-3 t-label text-text hover:brightness-110" data-testid={`${testId}-pick`}>
                {upload.isPending ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
                {t('source.pick')}
              </button>
            </MediaPickerPopover>
            <button type="button" onClick={trySample} className="inline-flex h-10 items-center justify-center gap-1.5 rounded-md t-label text-text-muted hover:bg-surface-3 hover:text-text" data-testid={`${testId}-sample`}>
              {saving ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}{t('source.sample')}
            </button>
          </div>
        </div>
      )}
      {value && samples.length > 1 && samples.some((s) => s.url === (value.sampleOf ?? value.url)) ? (
        <button type="button" onClick={trySample} className="mt-1.5 inline-flex h-8 items-center gap-1 t-caption text-text-muted hover:text-text">
          <Sparkles className="size-3.5" />{t('source.nextSample')}
        </button>
      ) : null}
    </div>
  );
}
