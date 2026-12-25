'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { Layers, Volume2, ArrowRightLeft } from 'lucide-react';
import { toast } from 'sonner';
import { SettingGroup, SettingRow } from '@/components/studio/studio-layout';
import { ModelPicker, AspectRatioPicker, OptionChips, ModelTags } from '@/components/studio/pickers';
import { PromptBuilder } from '@/components/studio/prompt-builder';
import { PromptBox, type MentionItem } from '@/components/studio/prompt-box';
import { FrameSlot, ReferenceUploader } from '@/components/studio/reference-uploader';
import { Segmented, Slider, Switch } from '@/components/ui/controls';
import { getModel, durationsFor, type ModelDef } from '@/lib/catalog/models';
import { videoPresets } from './preset-picker';
import { PresetCard } from './preset-picker';
import type { CreateState, VideoRes } from './shared';
import { VIDEO_RATIOS } from './shared';
import { RatioHint } from './ratio-hint';

export const isCreateModel = (m: ModelDef) => m.kind === 'video' && (m.capabilities.includes('text-to-video') || m.capabilities.includes('image-to-video'));

export function CreatePanel({ s, set, mentions, lockedRes, onLocked }: {
  s: CreateState;
  set: (patch: Partial<CreateState>) => void;
  mentions: MentionItem[];
  lockedRes: VideoRes[];
  onLocked: () => void;
}) {
  const t = useTranslations('video');
  const m = getModel(s.model)!;
  const canEnd = m.capabilities.includes('start-end-frame');
  const canSound = m.capabilities.includes('sound');
  const canMulti = m.capabilities.includes('multi-shot');
  // only the durations the model accepts at this resolution (the slider steps through them, nothing in between)
  const durs = allowedDurations(m, s.resolution);
  const durIdx = Math.max(0, durs.indexOf(s.duration));

  const onPreset = (id: string | null, model?: string) => {
    const p = id ? videoPresets.find((x) => x.id === id) : undefined;
    let next = model ?? s.model;
    if (p && !p.models.includes(next)) next = p.models[0];
    if (next !== s.model) toast.message(t('preset.modelSwitched', { model: getModel(next)?.name ?? next }));
    set({ preset: id, model: next });
  };

  return (
    <>
      <PresetCard value={s.preset} onChange={onPreset} />

      <SettingGroup label={t('create.frames')} hint={!canEnd ? t('create.endUnsupported', { model: m.name }) : undefined}>
        <div className="grid grid-cols-2 gap-2" data-testid="frame-slots">
          <FrameSlot value={s.start} onChange={(v) => set({ start: v })} label={t('create.startFrame')} />
          {canEnd ? (
            <FrameSlot value={s.end} onChange={(v) => set({ end: v })} label={t('create.endFrame')} />
          ) : (
            <div className="flex aspect-video flex-col items-center justify-center gap-1 rounded-md border border-dashed border-line px-2 text-center t-caption text-text-muted opacity-60" aria-disabled>
              <ArrowRightLeft className="size-4" />{t('create.endFrame')}
            </div>
          )}
        </div>
      </SettingGroup>

      <div className="rounded-md bg-surface-2 px-3 py-1.5">
        <SettingRow label={<span className="inline-flex items-center gap-2"><Layers className="size-4 text-text-muted" />{t('create.multiShot')}</span>} hint={canMulti ? t('create.multiShotHint') : t('create.unsupported', { model: m.name })}>
          <Switch checked={s.multiShot && canMulti} disabled={!canMulti} onCheckedChange={(v) => set({ multiShot: v })} aria-label={t('create.multiShot')} data-testid="multishot-switch" />
        </SettingRow>
      </div>

      <PromptBox
        value={s.prompt}
        onChange={(v) => set({ prompt: v })}
        kind="video"
        mentions={mentions}
        placeholder={t('create.placeholder')}
        id="video-prompt"
      />
      <PromptBuilder kind="video" value={s.prompt} onChange={(v) => set({ prompt: v })} />

      <div className="rounded-md bg-surface-2 px-3 py-1.5">
        <SettingRow label={<span className="inline-flex items-center gap-2"><Volume2 className="size-4 text-text-muted" />{t('create.sound')}</span>} hint={canSound ? t('create.soundHint') : t('create.unsupported', { model: m.name })}>
          <Switch checked={s.sound && canSound} disabled={!canSound} onCheckedChange={(v) => set({ sound: v })} aria-label={t('create.sound')} data-testid="sound-switch" />
        </SettingRow>
      </div>

      <SettingGroup label={t('create.elements')} action={<span className="t-caption text-text-muted" dir="ltr">{s.elements.length}/3</span>} hint={t('create.elementsHint')}>
        <ReferenceUploader value={s.elements} onChange={(v) => set({ elements: v })} max={3} kind="image" compact />
      </SettingGroup>

      <ModelPicker kind="video" value={s.model} onChange={(v) => set({ model: v })} filter={isCreateModel} autoContext={() => ({ prompt: s.prompt, hasImage: !!s.start, hasEnd: !!s.end, sound: s.sound })} />
      <div className="-mt-1 px-1"><ModelTags m={m} /></div>

      <SettingGroup label={t('create.duration')} action={<span className="t-credits text-text" dir="ltr" data-testid="duration-value">{s.duration}s</span>}>
        <Slider min={0} max={Math.max(1, durs.length - 1)} step={1} value={[durIdx]} disabled={durs.length < 2} onValueChange={([i]) => set({ duration: durs[Math.min(durs.length - 1, i)] })} aria-label={t('create.duration')} aria-valuetext={`${s.duration}s`} data-testid="duration-slider" />
        <div className="mt-1 flex justify-between t-caption text-text-muted" dir="ltr">{durs.map((d) => <span key={d} className={d === s.duration ? 'text-text' : undefined}>{d}s</span>)}</div>
      </SettingGroup>

      <SettingGroup label={t('aspectRatio')}>
        <AspectRatioPicker value={s.aspect} onChange={(v) => set({ aspect: v })} options={VIDEO_RATIOS.filter((r) => m.aspectRatios.includes(r))} />
        <RatioHint model={m} hasImage={!!s.start} onPick={(model, aspect) => set({ model, aspect })} />
      </SettingGroup>

      <SettingGroup label={t('resolution')} hint={lockedRes.some((r) => m.resolutions.includes(r)) ? t('resLockedHint') : undefined}>
        <div data-testid="resolution-chips">
          <OptionChips value={s.resolution} onChange={(v) => set({ resolution: v })} options={m.resolutions as VideoRes[]} ariaLabel={t('resolution')} locked={lockedRes} onLocked={onLocked} />
        </div>
      </SettingGroup>

      <SettingGroup label={t('create.bitrate')} hint={s.bitrate === 'high' ? t('create.bitrateHint') : undefined}>
        <Segmented
          value={s.bitrate}
          onChange={(v) => set({ bitrate: v })}
          ariaLabel={t('create.bitrate')}
          className="flex w-full [&>button]:flex-1"
          options={[{ value: 'standard', label: t('create.bitrateStandard') }, { value: 'high', label: t('create.bitrateHigh') }]}
        />
      </SettingGroup>
    </>
  );
}

/** Keep create settings valid for the chosen model (durations, resolutions, capabilities). */
export function normalizeCreate(s: CreateState, planMaxRank: number, rank: Record<string, number>): Partial<CreateState> | null {
  const m = getModel(s.model);
  if (!m) return null;
  const patch: Partial<CreateState> = {};
  const res = m.resolutions as VideoRes[];
  let resolution = s.resolution;
  if (!res.includes(s.resolution)) {
    const allowed = res.filter((r) => (rank[r] ?? 0) <= planMaxRank);
    resolution = patch.resolution = allowed.includes('720p') ? '720p' : (allowed[allowed.length - 1] ?? res[0]);
  }
  const durs = allowedDurations(m, resolution);
  if (!durs.includes(s.duration)) patch.duration = durs.reduce((a, b) => (Math.abs(b - s.duration) < Math.abs(a - s.duration) ? b : a), durs[0]);
  if (!m.aspectRatios.includes(s.aspect)) patch.aspect = '16:9';
  if (s.end && !m.capabilities.includes('start-end-frame')) patch.end = null;
  if (s.sound && !m.capabilities.includes('sound')) patch.sound = false;
  if (s.multiShot && !m.capabilities.includes('multi-shot')) patch.multiShot = false;
  return Object.keys(patch).length ? patch : null;
}

/** Durations the studio offers: the model's exact list (by resolution), within the 3–15 s the pricing allows. */
export function allowedDurations(m: ModelDef, resolution: string): number[] {
  const list = durationsFor(m, resolution).filter((d) => d >= 3 && d <= 15);
  return list.length ? list : [5];
}
