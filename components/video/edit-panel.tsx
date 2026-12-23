'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { AlertCircle, ArrowRight, CheckCircle2, Gauge, ImageIcon, Maximize, Mic, MessageSquareText, Replace, StretchHorizontal, Upload } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { SourcePicker } from '@/components/edit/source-picker';
import { SettingGroup } from '@/components/studio/studio-layout';
import { ModelPicker, OptionChips } from '@/components/studio/pickers';
import { PromptBox } from '@/components/studio/prompt-box';
import { FrameSlot, MediaPickerPopover } from '@/components/studio/reference-uploader';
import { Slider, Segmented } from '@/components/ui/controls';
import { Input, Textarea } from '@/components/ui/input';
import type { ModelDef } from '@/lib/catalog/models';
import { cn } from '@/lib/utils';
import { EDIT_OPS, VOICES, type EditOp, type EditState } from './shared';

const OP_ICON: Record<EditOp, React.ReactNode> = {
  extend: <StretchHorizontal />, replace: <Replace />, background: <ImageIcon />, lipsync: <MessageSquareText />, voice: <Mic />, fps: <Gauge />, resolution: <Maximize />,
};
export const isEditModel = (m: ModelDef) => m.kind === 'video' && !m.comingSoon && (m.capabilities.includes('video-edit') || m.capabilities.includes('image-to-video'));

/** Clip eligibility for edits: 1–10 s (real lip-sync: 2–10 s, the provider's limit). */
export const clipOk = (sec?: number, min = 1) => sec === undefined || (sec >= min && sec <= 10.05);

/** The model behind real lip-sync (flag `studio.lipsync`). */
export const LIPSYNC_MODEL = 'kling-lip-sync';

/** Validation for op-specific fields → i18n key of the problem, or null. */
export function editProblem(s: EditState, realLipsync = false): string | null {
  if (!s.src) return 'edit.needClip';
  const real = realLipsync && s.op === 'lipsync';
  if (!clipOk(s.src.durationSec, real ? 2 : 1)) return real ? 'edit.lipsyncClip' : 'edit.clipTooLong';
  if (real) return s.voiceFile ? null : 'edit.needVoiceFile';
  if (s.op === 'replace' && (!s.target.trim() || !s.replacement.trim())) return 'edit.needReplace';
  if (s.op === 'background' && !s.bgPrompt.trim() && !s.bgImage) return 'edit.needBackground';
  if (s.op === 'lipsync' && !s.script.trim()) return 'edit.needScript';
  return null;
}

/** `ops`: the operations a customer can use right now (the rest are hidden until their flag is on). */
export function EditPanel({ s, set, lockedRes, onLocked, realLipsync = false, ops = EDIT_OPS }: {
  s: EditState; set: (patch: Partial<EditState>) => void; lockedRes: string[]; onLocked: () => void; realLipsync?: boolean; ops?: EditOp[];
}) {
  const t = useTranslations('video');
  const dur = s.src?.durationSec;
  const real = realLipsync && s.op === 'lipsync';
  const ok = clipOk(dur, real ? 2 : 1);
  if (!ops.length) return <div className="h-40 animate-pulse rounded-md bg-surface-2" aria-busy="true" />; // the switches are loading

  return (
    <>
      <SettingGroup label={t('edit.clip')} hint={t('edit.clipHint')}>
        {s.src ? (
          <div className="space-y-2">
            <FrameSlot value={s.src} onChange={(v) => set({ src: v })} label={t('edit.clip')} kind="video" />
            <p className={cn('flex items-center gap-1.5 t-caption', ok ? 'text-text-muted' : 'text-danger')} data-testid="clip-status">
              {ok ? <CheckCircle2 className="size-3.5 text-success" /> : <AlertCircle className="size-3.5" />}
              {dur !== undefined ? <span dir="ltr">{dur.toFixed(1)}s</span> : null}
              {ok ? t('edit.clipOk') : real ? t('edit.lipsyncClip') : t('edit.clipTooLong')}
            </p>
          </div>
        ) : (
          <MediaPickerPopover kind="video" onPick={(r) => set({ src: r })}>
            <button type="button" className="flex aspect-video w-full flex-col items-center justify-center gap-2 rounded-md border border-dashed border-line t-label text-text-muted hover:bg-surface-3 hover:text-text" data-testid="edit-upload">
              <Upload className="size-5" />
              {t('edit.upload')}
              <span className="t-caption">{t('edit.uploadHint')}</span>
            </button>
          </MediaPickerPopover>
        )}
      </SettingGroup>

      <SettingGroup label={t('edit.operation')}>
        {ops.length > 1 ? <div className="mb-2 grid grid-cols-2 gap-1.5" role="radiogroup" aria-label={t('edit.operation')} data-testid="edit-ops">
          {ops.map((op) => (
            <button
              key={op}
              type="button"
              role="radio"
              aria-checked={s.op === op}
              onClick={() => set({ op })}
              data-testid={`op-${op}`}
              className={cn('flex h-11 items-center gap-2 rounded-sm px-2.5 text-start t-label transition-colors [&_svg]:size-4 [&_svg]:shrink-0', s.op === op ? 'bg-surface-3 text-text ring-1 ring-text/40' : 'text-text-muted hover:bg-surface-3 hover:text-text', op === 'resolution' && 'col-span-2 sm:col-span-1')}
            >
              {OP_ICON[op]}<span className="truncate">{t(`ops.${op}.label`)}</span>
            </button>
          ))}
        </div> : <p className="mb-1 flex items-center gap-2 t-label text-text [&_svg]:size-4" data-testid="edit-op-only">{OP_ICON[s.op]}{t(`ops.${s.op}.label`)}</p>}
        <p className="t-caption text-text-muted">{t(`ops.${s.op}.body`)}</p>
      </SettingGroup>

      <SettingGroup label={t('edit.details')}>
        {real ? <RealLipsyncFields s={s} set={set} /> : <OpFields s={s} set={set} lockedRes={lockedRes} onLocked={onLocked} />}
      </SettingGroup>

      {real ? null : <ModelPicker kind="video" value={s.model} onChange={(v) => set({ model: v })} filter={isEditModel} />}
    </>
  );
}

/** Real lip-sync: the person in the clip says a voice file from the library (any language). */
function RealLipsyncFields({ s, set }: { s: EditState; set: (patch: Partial<EditState>) => void }) {
  const t = useTranslations('video');
  return (
    <div className="space-y-2.5" data-testid="lipsync-real">
      <SourcePicker value={s.voiceFile} onChange={(r) => set({ voiceFile: r })} kind="audio" label={t('edit.voiceFile')} testId="lipsync-voice" />
      <Link href="/app/audio" className="inline-flex items-center gap-1 t-caption text-ember-ink underline-offset-4 hover:underline">{t('edit.makeVoice')}<ArrowRight className="size-3 rtl:-scale-x-100" /></Link>
      <p className="t-caption text-text-muted">{t('edit.lipsyncLimits')}</p>
    </div>
  );
}

function OpFields({ s, set, lockedRes, onLocked }: { s: EditState; set: (patch: Partial<EditState>) => void; lockedRes: string[]; onLocked: () => void }) {
  const t = useTranslations('video');
  switch (s.op) {
    case 'extend':
      return (
        <div className="space-y-3">
          <div>
            <div className="mb-1.5 flex items-center justify-between t-label text-text-muted"><span>{t('edit.extendBy')}</span><span className="t-credits text-text" dir="ltr">+{s.extendBy}s</span></div>
            <Slider min={1} max={10} step={1} value={[s.extendBy]} onValueChange={([v]) => set({ extendBy: v })} aria-label={t('edit.extendBy')} />
          </div>
          <PromptBox value={s.nextPrompt} onChange={(v) => set({ nextPrompt: v })} kind="video" minRows={2} placeholder={t('edit.nextPlaceholder')} id="edit-next" ariaLabel={t('edit.nextLabel')} />
        </div>
      );
    case 'replace':
      return (
        <div className="space-y-2.5">
          <label className="block"><span className="mb-1.5 block t-label text-text-muted">{t('edit.target')}</span><Input value={s.target} maxLength={200} onChange={(e) => set({ target: e.target.value })} placeholder={t('edit.targetPlaceholder')} data-testid="replace-target" /></label>
          <label className="block"><span className="mb-1.5 block t-label text-text-muted">{t('edit.replacement')}</span><Input value={s.replacement} maxLength={400} onChange={(e) => set({ replacement: e.target.value })} placeholder={t('edit.replacementPlaceholder')} data-testid="replace-with" /></label>
        </div>
      );
    case 'background':
      return (
        <div className="space-y-2.5">
          <label className="block"><span className="mb-1.5 block t-label text-text-muted">{t('edit.bgPrompt')}</span><Textarea value={s.bgPrompt} rows={2} maxLength={1000} onChange={(e) => set({ bgPrompt: e.target.value })} placeholder={t('edit.bgPlaceholder')} data-testid="bg-prompt" /></label>
          <FrameSlot value={s.bgImage} onChange={(v) => set({ bgImage: v })} label={t('edit.bgImage')} />
        </div>
      );
    case 'lipsync':
      return (
        <div className="space-y-2.5">
          <Segmented value={s.lang} onChange={(v) => set({ lang: v })} ariaLabel={t('edit.language')} className="flex w-full [&>button]:flex-1" options={[{ value: 'ar', label: t('lang.ar') }, { value: 'en', label: t('lang.en') }]} />
          <label className="block"><span className="mb-1.5 block t-label text-text-muted">{t('edit.script')}</span><Textarea value={s.script} rows={3} maxLength={1000} onChange={(e) => set({ script: e.target.value })} placeholder={t('edit.scriptPlaceholder')} dir="auto" data-testid="lipsync-script" /></label>
          <VoiceGrid value={s.voice} onChange={(v) => set({ voice: v })} />
        </div>
      );
    case 'voice':
      return <VoiceGrid value={s.voice} onChange={(v) => set({ voice: v })} />;
    case 'fps':
      return (
        <div>
          <span className="mb-1.5 block t-label text-text-muted">{t('edit.targetFps')}</span>
          <OptionChips value={s.fps} onChange={(v) => set({ fps: v })} options={[24, 30, 60] as (24 | 30 | 60)[]} ariaLabel={t('edit.targetFps')} format={(v) => `${v} fps`} />
        </div>
      );
    case 'resolution':
      return (
        <div data-testid="edit-res-chips">
          <span className="mb-1.5 block t-label text-text-muted">{t('edit.targetRes')}</span>
          <OptionChips value={s.targetRes} onChange={(v) => set({ targetRes: v })} options={['720p', '1080p', '4K'] as ('720p' | '1080p' | '4K')[]} ariaLabel={t('edit.targetRes')} locked={lockedRes as ('720p' | '1080p' | '4K')[]} onLocked={onLocked} />
        </div>
      );
  }
}

function VoiceGrid({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const t = useTranslations('video');
  return (
    <div>
      <span className="mb-1.5 block t-label text-text-muted">{t('edit.voice')}</span>
      <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label={t('edit.voice')}>
        {VOICES.map((v) => (
          <button key={v.id} type="button" role="radio" aria-checked={value === v.id} onClick={() => onChange(v.id)} data-testid={`voice-${v.id}`}
            className={cn('flex h-11 items-center justify-between gap-2 rounded-sm px-2.5 t-label', value === v.id ? 'bg-surface-3 text-text ring-1 ring-text/40' : 'text-text-muted hover:bg-surface-3 hover:text-text')}>
            <span>{v.name}</span><span className="t-caption text-text-muted">{t(`lang.${v.lang}`)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
