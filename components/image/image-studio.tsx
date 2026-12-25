'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { ChevronDown, Dices, Lock, LockOpen } from 'lucide-react';
import { StudioLayout, SettingGroup } from '@/components/studio/studio-layout';
import { ModelPicker, AspectRatioPicker, OptionChips, ModelTags } from '@/components/studio/pickers';
import { PromptBuilder } from '@/components/studio/prompt-builder';
import { PromptBox } from '@/components/studio/prompt-box';
import { inputUrl, ReferenceUploader, type RefItem } from '@/components/studio/reference-uploader';
import { useStudioGenerate } from '@/components/studio/use-generate';
import { ResultsPanel } from '@/components/studio/results-panel';
import { imageActions } from '@/components/studio/result-card';
import { Textarea } from '@/components/ui/input';
import { useMe } from '@/lib/api/hooks';
import { useUi } from '@/lib/stores/ui';
import { getModel } from '@/lib/catalog/models';
import { getPreset } from '@/lib/catalog/presets';
import { cn, l10n } from '@/lib/utils';
import { StudioFooter } from './studio-footer';
import { StylePresets } from './style-presets';
import { useMentionCharacters } from '@/components/video/shared';
import type { MentionItem } from '@/components/studio/prompt-box';
import { CHARACTER_REF_CAP, MENTION_RE } from '@/lib/characters/prompt';

export interface ImageStudioInit { model?: string; prompt?: string; ref?: string; ar?: string; preset?: string }

type Res = '1K' | '2K' | '4K';
const DEFAULT_MODEL = 'flux-schnell';
const randomSeed = () => Math.floor(Math.random() * 2_147_483_647);

/** Uploaded media are data URLs — send a short asset reference instead (inputs.url is capped server-side). */
export { inputUrl };

export function ImageStudio({ init }: { init: ImageStudioInit }) {
  const t = useTranslations('image');
  const locale = useLocale();
  const { data: me } = useMe();
  const openModal = useUi((s) => s.openModal);

  const startModel = (() => { const m = getModel(init.model ?? ''); return m && m.kind === 'image' && !m.comingSoon ? m.slug : DEFAULT_MODEL; })();
  const [model, setModel] = React.useState(startModel);
  const m = getModel(model) ?? getModel(DEFAULT_MODEL)!;
  const [prompt, setPrompt] = React.useState(init.prompt?.slice(0, 2000) ?? '');
  const [refs, setRefs] = React.useState<RefItem[]>(init.ref ? [{ id: 'ref-param', url: init.ref, kind: 'image', thumbUrl: init.ref }] : []);
  const [preset, setPreset] = React.useState<string | null>(init.preset && getPreset(init.preset) ? init.preset : null);
  const [aspect, setAspect] = React.useState(init.ar && m.aspectRatios.includes(init.ar) ? init.ar : defaultAspect(m));
  const [resolution, setResolution] = React.useState<Res>('1K');
  const [count, setCount] = React.useState(1);
  const [seed, setSeed] = React.useState<number | null>(null);
  const [seedLocked, setSeedLocked] = React.useState(false);
  const [negative, setNegative] = React.useState('');
  const [advanced, setAdvanced] = React.useState(false);

  // random seed on the client only (avoids a hydration mismatch)
  React.useEffect(() => { setSeed((s) => s ?? randomSeed()); }, []);

  // keep settings valid for the chosen model
  const maxImages = m.maxImages ?? 4;
  const resolutions = m.resolutions as Res[];
  React.useEffect(() => {
    if (!m.aspectRatios.includes(aspect)) setAspect(defaultAspect(m));
    if (!resolutions.includes(resolution)) setResolution((resolutions[0] ?? '1K') as Res);
    if (count > maxImages) setCount(maxImages);
  }, [m, aspect, resolution, count, maxImages, resolutions]);

  const planMax = me?.plan.maxResolution ?? '720p';
  const lockedRes: Res[] = planMax === '4K' ? [] : ['4K'];
  const needsRef = !m.capabilities.includes('text-to-image');
  // saved characters: @handle suggestions; the server adds their photos as references
  const chars = useMentionCharacters();
  const mentions: MentionItem[] = React.useMemo(() => (chars.data ?? []).map((c) => ({ handle: c.handle, label: c.name, thumb: c.coverUrl, kind: 'character' as const })), [chars.data]);
  const usesCharacter = React.useMemo(() => {
    const own = new Set((chars.data ?? []).map((c) => c.handle.toLowerCase()));
    return [...prompt.matchAll(MENTION_RE)].some((x) => own.has(x[1].toLowerCase()));
  }, [prompt, chars.data]);
  const charModelOk = !usesCharacter || model in CHARACTER_REF_CAP;

  const params = React.useMemo(
    () => ({ model, resolution, aspectRatio: aspect, numImages: count, ...(seed !== null ? { seed } : {}), ...(preset ? { preset } : {}) }),
    [model, resolution, aspect, count, seed, preset],
  );
  const inputs = React.useMemo(() => refs.map((r) => ({ kind: 'image' as const, url: inputUrl(r), label: 'reference' })), [refs]);

  const g = useStudioGenerate({
    tool: 'image.create',
    params,
    prompt,
    negativePrompt: negative.trim() || undefined,
    inputs,
    requirePrompt: true,
    requireInputs: needsRef ? 1 : 0,
    onCreated: () => { if (!seedLocked) setSeed(randomSeed()); },
  });

  const upgrade = () => openModal('upgrade', { reason: 'resolution_locked' });
  const presetName = preset ? l10n(getPreset(preset)?.name, locale) : null;
  const summary = [m.name, aspect, resolution, count > 1 ? `×${count}` : null, presetName].filter(Boolean).join(' · ');

  const panel = (
    <>
      <ModelPicker kind="image" value={model} onChange={setModel} autoContext={() => ({ prompt, hasImage: refs.length > 0 })} />
      <div className="-mt-1 flex items-center justify-between gap-2 px-1"><ModelTags m={m} /></div>

      <PromptBox value={prompt} onChange={setPrompt} kind="image" placeholder={t('placeholder')} mentions={mentions} />
      <PromptBuilder kind="image" value={prompt} onChange={setPrompt} />
      {!charModelOk ? <p className="-mt-1 px-1 t-caption text-warning" data-testid="character-model-hint">{t('characterModel')}</p> : null}

      <SettingGroup
        label={t('references')}
        action={<span className="t-caption text-text-muted" dir="ltr">{refs.length}/4</span>}
        hint={needsRef ? t('needsRef', { model: m.name }) : undefined}
      >
        <ReferenceUploader value={refs} onChange={setRefs} max={4} kind="image" />
      </SettingGroup>

      <SettingGroup label={t('style')}>
        <StylePresets value={preset} onChange={setPreset} />
      </SettingGroup>

      <SettingGroup label={t('aspectRatio')}>
        <AspectRatioPicker value={aspect} onChange={setAspect} options={m.aspectRatios} />
      </SettingGroup>

      <SettingGroup label={t('resolution')} hint={lockedRes.length && resolutions.includes('4K') ? t('res4kHint') : undefined}>
        <div data-testid="resolution-chips">
          <OptionChips value={resolution} onChange={setResolution} options={resolutions} ariaLabel={t('resolution')} locked={lockedRes} onLocked={upgrade} />
        </div>
      </SettingGroup>

      <SettingGroup label={t('count')}>
        <div data-testid="count-chips">
          <OptionChips value={count} onChange={setCount} options={[1, 2, 3, 4].filter((n) => n <= maxImages)} ariaLabel={t('count')} />
        </div>
      </SettingGroup>

      <div className="rounded-md bg-surface-2">
        <button type="button" onClick={() => setAdvanced((v) => !v)} aria-expanded={advanced} className="flex h-11 w-full items-center justify-between gap-2 px-3 t-label text-text-muted hover:text-text" data-testid="advanced-toggle">
          {t('advanced')}
          <ChevronDown className={cn('size-4 transition-transform', advanced && 'rotate-180')} />
        </button>
        {advanced && (
          <div className="flex flex-col gap-3 px-3 pb-3">
            <div>
              <label htmlFor="img-seed" className="mb-1.5 block t-label text-text-muted">{t('seed')}</label>
              <div className="flex items-center gap-1.5">
                <input
                  id="img-seed"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={seed ?? ''}
                  onChange={(e) => { const v = e.target.value; setSeed(v === '' ? null : Math.max(0, Math.min(2_147_483_647, Math.floor(Number(v)) || 0))); setSeedLocked(true); }}
                  className="h-10 min-w-0 flex-1 rounded-md border border-line bg-surface-3 px-3 font-mono text-[13px] text-text outline-none focus:border-ultra"
                  dir="ltr"
                  data-testid="seed-input"
                />
                <button type="button" onClick={() => setSeed(randomSeed())} className="grid size-10 shrink-0 place-items-center rounded-md text-text-muted hover:bg-surface-3 hover:text-text" aria-label={t('seedRandom')} title={t('seedRandom')}>
                  <Dices className="size-4" />
                </button>
                <button type="button" onClick={() => setSeedLocked((v) => !v)} aria-pressed={seedLocked} className={cn('grid size-10 shrink-0 place-items-center rounded-md hover:bg-surface-3', seedLocked ? 'bg-surface-3 text-text' : 'text-text-muted')} aria-label={seedLocked ? t('seedUnlock') : t('seedLock')} title={seedLocked ? t('seedUnlock') : t('seedLock')} data-testid="seed-lock">
                  {seedLocked ? <Lock className="size-4" /> : <LockOpen className="size-4" />}
                </button>
              </div>
              <p className="mt-1.5 t-caption text-text-muted">{seedLocked ? t('seedLockedHint') : t('seedRandomHint')}</p>
            </div>
            <div>
              <label htmlFor="img-negative" className="mb-1.5 block t-label text-text-muted">{t('negative')}</label>
              <Textarea id="img-negative" value={negative} maxLength={2000} rows={2} onChange={(e) => setNegative(e.target.value)} placeholder={t('negativePlaceholder')} data-testid="negative-input" />
            </div>
          </div>
        )}
      </div>
    </>
  );

  return (
    <>
      <h1 className="sr-only">{t('title')}</h1>
      <StudioLayout
        panel={panel}
        footer={<StudioFooter buttonProps={g.buttonProps} prompt={prompt} onPrompt={setPrompt} kind="image" mentions={mentions} />}
        mobileSummary={summary}
        results={
          <div className="px-3 pt-3 lg:px-0 lg:pt-0">
            <ResultsPanel
              filters={{ toolPrefix: 'image.' }}
              actions={imageActions}
              communityKind="image"
              emptyTitle={t('emptyTitle')}
              how={[1, 2, 3].map((i) => ({ title: t(`how.${i}.title` as 'how.1.title'), body: t(`how.${i}.body` as 'how.1.body') }))}
            />
            <div className="h-28 lg:hidden" aria-hidden />
          </div>
        }
      />
    </>
  );
}

/** "auto" (same shape as the input photo) when the model offers it, else square. */
function defaultAspect(m: { aspectRatios: string[] }) {
  return m.aspectRatios.includes('auto') ? 'auto' : '1:1';
}
