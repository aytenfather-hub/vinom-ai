'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Clapperboard, FolderPlus, ImagePlus, Loader2, PackageOpen, Smartphone, Sparkles, Tv, Users, X, Zap } from 'lucide-react';
import { toast } from 'sonner';
import { useRouter } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import { Segmented, Select } from '@/components/ui/controls';
import { AspectRatioPicker, OptionChips } from '@/components/studio/pickers';
import { MediaPickerPopover } from '@/components/studio/reference-uploader';
import { GenerateButton } from '@/components/studio/generate-button';
import { useStudioGenerate } from '@/components/studio/use-generate';
import { useUi } from '@/lib/stores/ui';
import { cn, fmtDate } from '@/lib/utils';
import type { Generation } from '@/lib/types';
import { promoWas, useCreateMProject, usePromo, useServerQuote, useLockedResolutions, useHydrated } from './api';
import { AvatarSlot, presenterById, presenterRef } from './presenters';
import { AD_TYPES, ASPECTS, DURATIONS, HOOKS, LANGUAGES, REAL_ADS, RESOLUTIONS, SETTINGS, adParams, type AdBrief, type AdType } from './types';

export const adTypeIcon: Record<AdType, React.ReactNode> = {
  'tv-spot': <Tv />, ugc: <Users />, unboxing: <PackageOpen />, 'hyper-motion': <Zap />, commercial: <Clapperboard />,
};

/** Human-readable prompt sent with the job (extra brief fields travel in the prompt; params stay schema-exact). */
export function useComposePrompt() {
  const t = useTranslations('mstudio');
  return React.useCallback((b: AdBrief) => {
    const hook = (HOOKS as readonly string[]).includes(b.hook) ? t(`hooks.${b.hook}`) : b.hook;
    const setting = (SETTINGS as readonly string[]).includes(b.setting) ? t(`settings.${b.setting}`) : b.setting;
    const parts = [
      `${t(`adTypes.${b.adType}`)} · ${b.productName.trim() || t(b.mode === 'app' ? 'editor.theApp' : 'editor.theProduct')}`,
      b.description.trim(),
      `${t('editor.hook')}: ${hook}`,
      `${t('editor.setting')}: ${setting}`,
      `${t('editor.language')}: ${t(`languages.${b.language}`)}`,
    ];
    const av = presenterById(b.avatarId);
    if (av) parts.push(`${t('editor.avatar')}: ${av.name}`);
    return parts.filter(Boolean).join('\n');
  }, [t]);
}

export function briefInputs(b: AdBrief) {
  const inputs: { kind: 'image'; url: string; label: string }[] = [];
  if (b.productImage) inputs.push({ kind: 'image', url: b.productImage, label: 'product' });
  if (b.avatarId) inputs.push({ kind: 'image', url: presenterRef(b.avatarId), label: 'avatar' });
  return inputs;
}

function Chip({ active, onClick, children, testId }: { active: boolean; onClick: () => void; children: React.ReactNode; testId?: string }) {
  return (
    <button type="button" role="radio" aria-checked={active} onClick={onClick} data-testid={testId}
      className={cn('inline-flex h-10 items-center gap-1.5 rounded-sm border px-3 t-label transition-colors [&_svg]:size-4', active ? 'border-text/40 bg-surface-3 text-text' : 'border-line text-text-muted hover:bg-surface-2 hover:text-text')}>
      {children}
    </button>
  );
}

export function ProductSlot({ value, onChange, label }: { value: string | null; onChange: (v: string | null) => void; label: string }) {
  const t = useTranslations('mstudio');
  return (
    <div className="relative">
      {value ? (
        <div className="relative aspect-[4/5] overflow-hidden rounded-md bg-surface-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={value} alt={label} className="size-full object-cover" />
          <span className="absolute inset-x-1.5 bottom-1.5 truncate rounded-[6px] bg-scrim px-1.5 py-0.5 text-[11px] font-semibold text-bone">{label}</span>
          <button type="button" onClick={() => onChange(null)} className="absolute end-1.5 top-1.5 grid size-6 place-items-center rounded-full bg-scrim text-bone" aria-label={t('editor.removeImage')}><X className="size-3.5" /></button>
        </div>
      ) : (
        <MediaPickerPopover kind="image" onPick={(r) => onChange(r.url)}>
          <button type="button" data-testid="product-slot" className="flex aspect-[4/5] w-full flex-col items-center justify-center gap-1.5 rounded-md border border-dashed border-line t-caption text-text-muted hover:bg-surface-3 hover:text-text">
            <ImagePlus className="size-5" />{label}
          </button>
        </MediaPickerPopover>
      )}
    </div>
  );
}

/** The Marketing Studio editor card (hero of /app/marketing). Controlled by the parent so gallery "Try" can prefill it. */
export function AdEditor({ brief, setBrief, onCreated }: { brief: AdBrief; setBrief: React.Dispatch<React.SetStateAction<AdBrief>>; onCreated?: (g: Generation) => void }) {
  const t = useTranslations('mstudio');
  const locale = useLocale();
  const router = useRouter();
  const openModal = useUi((s) => s.openModal);
  const promo = usePromo();
  const createProject = useCreateMProject();
  const compose = useComposePrompt();
  const [customHook, setCustomHook] = React.useState(!(HOOKS as readonly string[]).includes(brief.hook));
  React.useEffect(() => setCustomHook(!(HOOKS as readonly string[]).includes(brief.hook)), [brief.hook]);

  const set = <K extends keyof AdBrief>(k: K, v: AdBrief[K]) => setBrief((b) => ({ ...b, [k]: v }));
  const params = React.useMemo(() => adParams(brief), [brief]);
  const prompt = React.useMemo(() => compose(brief), [brief, compose]);
  const inputs = React.useMemo(() => briefInputs(brief), [brief]);
  const g = useStudioGenerate({ tool: 'mstudio.ad', params, prompt, inputs, requirePrompt: false, extraValid: brief.description.trim().length > 0, onCreated });
  const sq = useServerQuote('mstudio.ad', params, g.state !== 'locked');
  const shownQuote = sq.data ?? g.quote;
  const was = promoWas(shownQuote?.total, promo.data);
  const locked = useLockedResolutions();
  const hydrated = useHydrated();

  const saveAsProject = async () => {
    try {
      const p = await createProject.mutateAsync({ brief });
      toast.success(t('shell.created'));
      router.push(`/app/marketing/projects/${p.id}`);
    } catch { toast.error(t('errors.generic')); }
  };

  return (
    <section id="ad-editor" className="scroll-mt-32 rounded-lg border border-line bg-surface-1 p-3 sm:p-5" aria-label={t('editor.title')} data-testid="ad-editor">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        {/* Brief */}
        <div className="min-w-0 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Segmented value={brief.mode} onChange={(v) => set('mode', v)} ariaLabel={t('editor.mode')} layoutId="ms-mode"
              options={[{ value: 'product', label: <><PackageOpen className="size-4" />{t('editor.product')}</> }, { value: 'app', label: <><Smartphone className="size-4" />{t('editor.app')}</> }]} />
            <Input value={brief.productName} onChange={(e) => set('productName', e.target.value.slice(0, 120))} placeholder={brief.mode === 'app' ? t('editor.appNamePh') : t('editor.productNamePh')}
              aria-label={t('editor.productName')} className="h-10 min-w-0 flex-1 sm:max-w-xs" data-testid="product-name" />
          </div>
          <div>
            <label htmlFor="ad-desc" className="mb-1.5 block t-label text-text-muted">{t('editor.description')}</label>
            <Textarea id="ad-desc" rows={4} value={brief.description} onChange={(e) => set('description', e.target.value.slice(0, 2000))}
              placeholder={brief.mode === 'app' ? t('editor.descriptionAppPh') : t('editor.descriptionPh')} data-testid="ad-description" />
          </div>
          <fieldset>
            <legend className="mb-1.5 t-label text-text-muted">{t('editor.adType')}</legend>
            <div role="radiogroup" aria-label={t('editor.adType')} className="flex flex-wrap gap-2">
              {AD_TYPES.map((a) => <Chip key={a} active={brief.adType === a} onClick={() => set('adType', a)} testId={`adtype-${a}`}>{adTypeIcon[a]}{t(`adTypes.${a}`)}</Chip>)}
            </div>
          </fieldset>
          <fieldset>
            <legend className="mb-1.5 t-label text-text-muted">{t('editor.hook')}</legend>
            <div role="radiogroup" aria-label={t('editor.hook')} className="flex flex-wrap gap-2">
              {HOOKS.map((h) => <Chip key={h} active={!customHook && brief.hook === h} onClick={() => { setCustomHook(false); set('hook', h); }}>{t(`hooks.${h}`)}</Chip>)}
              <Chip active={customHook} onClick={() => { setCustomHook(true); set('hook', ''); }}><Sparkles />{t('editor.customHook')}</Chip>
            </div>
            {customHook && <Input className="mt-2" autoFocus value={brief.hook} onChange={(e) => set('hook', e.target.value.slice(0, 200))} placeholder={t('editor.customHookPh')} aria-label={t('editor.customHook')} />}
          </fieldset>
          <fieldset>
            <legend className="mb-1.5 t-label text-text-muted">{t('editor.setting')}</legend>
            <div role="radiogroup" aria-label={t('editor.setting')} className="flex flex-wrap gap-2">
              {SETTINGS.map((s) => <Chip key={s} active={brief.setting === s} onClick={() => set('setting', s)}>{t(`settings.${s}`)}</Chip>)}
            </div>
          </fieldset>
        </div>

        {/* Slots + settings + generate */}
        <div className="min-w-0 space-y-3">
          <div className="rounded-md bg-surface-2 p-3">
            <div className="mb-2.5 t-label text-text-muted">{t('editor.slots')}</div>
            <div className="grid grid-cols-2 gap-2">
              <ProductSlot value={brief.productImage} onChange={(v) => set('productImage', v)} label={brief.mode === 'app' ? t('editor.appScreen') : t('editor.productImage')} />
              {REAL_ADS ? null : <AvatarSlot value={brief.avatarId} onChange={(v) => set('avatarId', v)} />}
            </div>
          </div>
          <div className="space-y-3 rounded-md bg-surface-2 p-3">
            <div>
              <div className="mb-1.5 t-label text-text-muted">{t('editor.duration')}</div>
              <OptionChips value={brief.duration} onChange={(v) => set('duration', v)} options={[...DURATIONS]} ariaLabel={t('editor.duration')} format={(v) => `${v}s`} />
            </div>
            <div>
              <div className="mb-1.5 t-label text-text-muted">{t('editor.aspect')}</div>
              <AspectRatioPicker value={brief.aspectRatio} onChange={(v) => set('aspectRatio', v)} options={[...ASPECTS]} />
            </div>
            <div>
              <div className="mb-1.5 t-label text-text-muted">{t('editor.resolution')}</div>
              <OptionChips value={brief.resolution} onChange={(v) => set('resolution', v)} options={[...RESOLUTIONS]} ariaLabel={t('editor.resolution')} locked={locked}
                onLocked={() => openModal('upgrade', { reason: 'resolution_locked' })} />
            </div>
            <div>
              <div className="mb-1.5 t-label text-text-muted">{t('editor.language')}</div>
              <Select value={brief.language} onValueChange={(v) => set('language', v as AdBrief['language'])} ariaLabel={t('editor.language')}
                options={LANGUAGES.map((l) => ({ value: l, label: t(`languages.${l}`) }))} />
            </div>
          </div>
          {promo.data?.active && (
            <p className="flex items-center justify-between gap-2 t-caption text-text-muted" data-testid="promo-line">
              <span className="rounded-[6px] bg-ember-soft px-1.5 py-0.5 font-semibold text-ember-ink">{t('promo.badge', { n: promo.data.percentOff })}</span>
              <span>{t('promo.ends', { date: fmtDate(promo.data.endsAt, locale, { month: 'short', day: 'numeric' }) })}</span>
            </p>
          )}
          <GenerateButton {...g.buttonProps} state={hydrated ? g.state : 'invalid'} quote={shownQuote} strikeCost={hydrated && (g.state === 'ready' || g.state === 'invalid') ? was : null}
            disabledReason={t('editor.needDescription')} testId="mstudio-generate" />
          {!brief.description.trim() && <p className="t-caption text-text-muted">{t('editor.needDescription')}</p>}
          <Button variant="outline" className="w-full" onClick={saveAsProject} disabled={REAL_ADS || createProject.isPending} title={REAL_ADS ? t('soonProjects') : undefined} data-testid="save-as-project">
            {createProject.isPending ? <Loader2 className="animate-spin" /> : <FolderPlus />}{t('editor.openAsProject')}
          </Button>
        </div>
      </div>
    </section>
  );
}
