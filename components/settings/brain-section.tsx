'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ImagePlus, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Field, Input, Textarea } from '@/components/ui/input';
import { Select, Switch } from '@/components/ui/controls';
import { api, ApiClientError } from '@/lib/api/client';
import { useFeature } from '@/lib/api/catalog';
import { fonts, fontPairs, getFont } from '@/lib/fonts/catalog';
import { MediaPickerPopover, type RefItem } from '@/components/studio/reference-uploader';
import { Link } from '@/i18n/navigation';
import { SectionHeader, SectionSkeleton, SettingRow, SettingsCard } from './kit';

interface BrandKit { name: string; logoAssetId: string | null; colors: string[]; headingFont: string | null; bodyFont: string | null; tone: string; useInPrompts: boolean }
interface Learned { since: string | null; total: number; models: { slug: string; name: string; n: number }[]; aspects: { value: string; n: number }[]; resolutions: { value: string; n: number }[]; kinds: { value: string; n: number }[] }

/** Settings → «المخ»: brand kit (flag brain.brand_kit) and learned preferences (flag brain.preferences). */
export function BrainSection() {
  const t = useTranslations('settings.brain');
  const kitOn = useFeature('brain.brand_kit');
  const prefsOn = useFeature('brain.preferences');
  return (
    <div className="flex flex-col gap-4" data-testid="brain-section">
      <SectionHeader title={t('title')} description={t('subtitle')} />
      {kitOn ? <BrandKitCard /> : null}
      {prefsOn ? <LearnedCard /> : null}
      {!kitOn && !prefsOn ? <p className="t-body text-text-muted">{t('soon')}</p> : null}
    </div>
  );
}

function BrandKitCard() {
  const t = useTranslations('settings.brain');
  const fontsOn = useFeature('fonts.library');
  const brandOn = useFeature('studio.brand');
  const locale = useLocale();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['brain', 'kit'], queryFn: () => api<{ kit: BrandKit }>('/api/brain/brand-kit').then((r) => r.kit) });
  const [kit, setKit] = React.useState<BrandKit | null>(null);
  const [logo, setLogo] = React.useState<RefItem | null>(null);
  React.useEffect(() => { if (q.data && !kit) setKit(q.data); }, [q.data, kit]);
  const save = useMutation({
    mutationFn: (k: BrandKit) => api<{ kit: BrandKit }>('/api/brain/brand-kit', { method: 'PUT', body: k }).then((r) => r.kit),
    onSuccess: (k) => { setKit(k); qc.setQueryData(['brain', 'kit'], k); toast.success(t('saved')); },
    onError: (e) => toast.error(e instanceof ApiClientError ? e.message : t('error')),
  });
  if (!kit) return <SettingsCard title={t('kit.title')}><SectionSkeleton rows={4} /></SettingsCard>;
  const set = (p: Partial<BrandKit>) => setKit({ ...kit, ...p });
  const fontOptions = fonts.map((f) => ({ value: f.id, label: `${f.family}${f.script === 'arabic' ? ' · ع' : ''}` }));
  const pair = (id: string) => { const p = fontPairs.find((x) => x.id === id); if (p) set({ headingFont: p.heading, bodyFont: p.body }); };
  return (
    <SettingsCard title={t('kit.title')} description={t('kit.hint')} testId="brand-kit">
      <div className="grid gap-4 md:grid-cols-2">
        <Field label={t('kit.name')}><Input value={kit.name} maxLength={60} onChange={(e) => set({ name: e.target.value })} data-testid="kit-name" /></Field>
        <Field label={t('kit.logo')}>
          <div className="flex items-center gap-2">
            <MediaPickerPopover kind="image" onPick={(r) => { setLogo(r); set({ logoAssetId: r.assetId ?? null }); }}>
              <Button variant="secondary" size="sm" type="button"><ImagePlus />{kit.logoAssetId ? t('kit.changeLogo') : t('kit.pickLogo')}</Button>
            </MediaPickerPopover>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {logo?.thumbUrl ? <img src={logo.thumbUrl} alt="" className="size-10 rounded-md object-contain" /> : kit.logoAssetId ? <span className="t-caption text-text-muted">{t('kit.logoSet')}</span> : null}
            {kit.logoAssetId ? <Button variant="ghost" size="sm" type="button" aria-label={t('kit.removeLogo')} onClick={() => { setLogo(null); set({ logoAssetId: null }); }}><X /></Button> : null}
          </div>
        </Field>
      </div>
      <Field label={t('kit.colors')} className="mt-4">
        <div className="flex flex-wrap items-center gap-2">
          {kit.colors.map((c, i) => (
            <span key={i} className="flex items-center gap-1 rounded-md border border-line p-1">
              <input type="color" value={c} onChange={(e) => set({ colors: kit.colors.map((x, j) => (j === i ? e.target.value : x)) })} aria-label={`${t('kit.colors')} ${i + 1}`} className="size-8 cursor-pointer rounded bg-transparent" />
              <span className="font-mono text-[12px] text-text-muted" dir="ltr">{c}</span>
              <button type="button" onClick={() => set({ colors: kit.colors.filter((_, j) => j !== i) })} aria-label={t('kit.removeColor')} className="p-1 text-text-muted hover:text-text"><Trash2 className="size-3.5" /></button>
            </span>
          ))}
          {kit.colors.length < 6 ? <Button variant="ghost" size="sm" type="button" onClick={() => set({ colors: [...kit.colors, '#7c5cff'] })}>{t('kit.addColor')}</Button> : null}
        </div>
      </Field>
      <div className="mt-4 grid gap-4 md:grid-cols-3">
        <Field label={t('kit.pair')}><Select value="" onValueChange={pair} placeholder={t('kit.pairPick')} options={fontPairs.map((p) => ({ value: p.id, label: `${p.mood[locale === 'ar' ? 'ar' : 'en']} — ${getFont(p.heading)?.family} + ${getFont(p.body)?.family}` }))} /></Field>
        <Field label={t('kit.heading')}><Select value={kit.headingFont ?? ''} onValueChange={(v) => set({ headingFont: v })} placeholder="—" options={fontOptions} /></Field>
        <Field label={t('kit.body')}><Select value={kit.bodyFont ?? ''} onValueChange={(v) => set({ bodyFont: v })} placeholder="—" options={fontOptions} /></Field>
      </div>
      {fontsOn ? <Link href="/app/fonts" className="mt-2 inline-block t-caption text-ultra hover:underline">{t('kit.browseFonts')}</Link> : null}
      {brandOn ? <Link href="/app/brand" className="ms-4 mt-2 inline-block t-caption text-ultra hover:underline" data-testid="brain-brand-studio-link">{t('kit.openBrandStudio')}</Link> : null}
      <Field label={t('kit.tone')} className="mt-4"><Textarea rows={3} maxLength={300} value={kit.tone} onChange={(e) => set({ tone: e.target.value })} placeholder={t('kit.tonePlaceholder')} /></Field>
      <SettingRow label={t('kit.useInPrompts')} description={t('kit.useInPromptsHint')} className="mt-2">
        <Switch checked={kit.useInPrompts} onCheckedChange={(v) => set({ useInPrompts: v })} aria-label={t('kit.useInPrompts')} />
      </SettingRow>
      <div className="mt-4 flex justify-end"><Button onClick={() => save.mutate(kit)} disabled={save.isPending} data-testid="kit-save">{t('save')}</Button></div>
    </SettingsCard>
  );
}

function LearnedCard() {
  const t = useTranslations('settings.brain');
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['brain', 'learned'], queryFn: () => api<Learned>('/api/brain/preferences') });
  const clear = useMutation({
    mutationFn: () => api<Learned>('/api/brain/preferences', { method: 'DELETE' }),
    onSuccess: (d) => { qc.setQueryData(['brain', 'learned'], d); toast.success(t('cleared')); },
    onError: (e) => toast.error(e instanceof ApiClientError ? e.message : t('error')),
  });
  const d = q.data;
  const list = (xs: { label: string; n: number }[]) => (xs.length ? xs.map((x) => `${x.label} (${x.n})`).join(' · ') : '—');
  return (
    <SettingsCard title={t('learned.title')} description={t('learned.hint')} testId="learned">
      {!d ? <SectionSkeleton rows={3} /> : (
        <dl className="grid gap-2 t-body">
          <div className="flex justify-between gap-3"><dt className="text-text-muted">{t('learned.models')}</dt><dd>{list(d.models.map((m) => ({ label: m.name, n: m.n })))}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-text-muted">{t('learned.aspects')}</dt><dd dir="ltr">{list(d.aspects.map((m) => ({ label: m.value, n: m.n })))}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-text-muted">{t('learned.resolutions')}</dt><dd dir="ltr">{list(d.resolutions.map((m) => ({ label: m.value, n: m.n })))}</dd></div>
          <p className="t-caption text-text-muted">{t('learned.based', { n: d.total })}</p>
        </dl>
      )}
      <div className="mt-4 flex justify-end"><Button variant="secondary" onClick={() => clear.mutate()} disabled={clear.isPending} data-testid="learned-clear">{t('learned.clear')}</Button></div>
    </SettingsCard>
  );
}
