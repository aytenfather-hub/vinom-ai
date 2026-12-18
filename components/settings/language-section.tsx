'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Check, Loader2 } from 'lucide-react';
import { z } from 'zod';
import { Field } from '@/components/ui/input';
import { Select } from '@/components/ui/controls';
import { useSwitchLocale } from '@/components/layout/locale-switcher';
import { useMe } from '@/lib/api/hooks';
import { useSettings, useUpdatePreferences } from '@/lib/api/settings';
import { CURRENCIES, DATE_FORMATS, NUMBER_FORMATS, REGIONS, TIME_ZONES } from './schemas';
import { SaveBar, SectionHeader, SectionSkeleton, SettingsCard, useSaver, useSettingsForm, useToastError, useUnsavedGuard } from './kit';
import { cn } from '@/lib/utils';

const regionSchema = z.object({
  region: z.enum(REGIONS),
  timeZone: z.enum(TIME_ZONES),
  currency: z.enum(CURRENCIES),
  dateFormat: z.enum(DATE_FORMATS),
  numberFormat: z.enum(NUMBER_FORMATS),
});
type RegionForm = z.infer<typeof regionSchema>;

const SAMPLE_DATE = new Date('2026-03-21T18:45:00Z');
const SAMPLE_NUMBER = 1234567.89;

/** Date/number preview following the chosen formats (shared idea for Phase 2 formatting helpers). */
export function previewDate(fmt: RegionForm['dateFormat'], locale: string, timeZone: string, d = SAMPLE_DATE) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(d);
  const get = (k: string) => parts.find((p) => p.type === k)?.value ?? '';
  const [dd, mm, yy] = [get('day'), get('month'), get('year')];
  const time = new Intl.DateTimeFormat(locale === 'ar' ? 'ar-u-nu-latn' : 'en-US', { timeZone, hour: 'numeric', minute: '2-digit' }).format(d);
  if (fmt === 'dmy') return `${dd}/${mm}/${yy} · ${time}`;
  if (fmt === 'mdy') return `${mm}/${dd}/${yy} · ${time}`;
  if (fmt === 'ymd') return `${yy}-${mm}-${dd} · ${time}`;
  return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-US', { timeZone, dateStyle: 'long', timeStyle: 'short' }).format(d);
}
export function previewNumber(fmt: RegionForm['numberFormat'], locale: string, n = SAMPLE_NUMBER) {
  const base = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);
  if (fmt === 'comma') return base;
  if (fmt === 'dot') return base.replace(/,/g, '#').replace('.', ',').replace(/#/g, '.');
  if (fmt === 'space') return base.replace(/,/g, '\u202f').replace('.', ',');
  return new Intl.NumberFormat(locale === 'ar' ? 'ar-SA-u-nu-latn' : 'en-US', { minimumFractionDigits: 2 }).format(n);
}

export function LanguageSection() {
  const t = useTranslations('settings');
  const locale = useLocale();
  const save = useSaver();
  const toastError = useToastError();
  const switchLocale = useSwitchLocale();
  const { data: me } = useMe();
  const { data: settings } = useSettings();
  const update = useUpdatePreferences();
  const [switching, setSwitching] = React.useState<string | null>(null);
  const source = React.useMemo<RegionForm | undefined>(() => (me && settings ? {
    region: settings.region,
    timeZone: ((TIME_ZONES as readonly string[]).includes(me.preferences.timeZone) ? me.preferences.timeZone : 'Asia/Riyadh') as RegionForm['timeZone'],
    currency: me.preferences.currency,
    dateFormat: settings.dateFormat,
    numberFormat: settings.numberFormat,
  } : undefined), [me, settings]);
  const form = useSettingsForm<RegionForm>(source, regionSchema);
  const guard = useUnsavedGuard(form.dirty);
  const [now, setNow] = React.useState<Date | null>(null);
  React.useEffect(() => { setNow(new Date()); const id = setInterval(() => setNow(new Date()), 30_000); return () => clearInterval(id); }, []);
  const names = React.useMemo(() => ({
    region: new Intl.DisplayNames([locale], { type: 'region' }),
    currency: new Intl.DisplayNames([locale], { type: 'currency' }),
  }), [locale]);

  if (!me || !form.values) return <><SectionHeader title={t('nav.language')} description={t('language.subtitle')} /><SectionSkeleton /></>;
  const v = form.values;

  const chooseLocale = async (l: 'en' | 'ar') => {
    if (l === locale || form.dirty) { if (form.dirty) toast(t('language.saveFirst')); return; }
    setSwitching(l);
    try {
      await update.mutateAsync({ locale: l });
      switchLocale(l);
    } catch (e) { toastError(e); setSwitching(null); }
  };
  const onSave = async () => {
    const data = form.validate();
    if (!data) return;
    const r = await save(() => update.mutateAsync(data), { success: t('language.saved') });
    if (r) form.commit(data);
  };
  const tzLabel = (tz: string) => {
    const off = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'shortOffset' }).formatToParts(new Date()).find((p) => p.type === 'timeZoneName')?.value ?? '';
    const city = tz === 'UTC' ? 'UTC' : tz.split('/').pop()!.replace(/_/g, ' ');
    return `${city} (${off.replace('GMT', 'UTC')})`;
  };

  return (
    <div className="flex flex-col gap-4">
      <SectionHeader title={t('nav.language')} description={t('language.subtitle')} />

      <SettingsCard title={t('language.ui')} description={t('language.uiHint')}>
        <div role="radiogroup" aria-label={t('language.ui')} className="grid gap-2 sm:grid-cols-2">
          {([['en', 'English', 'English'], ['ar', 'العربية', 'Arabic · RTL']] as const).map(([l, native, sub]) => {
            const on = l === locale;
            return (
              <button key={l} type="button" role="radio" aria-checked={on} onClick={() => chooseLocale(l)} data-testid={`locale-${l}`}
                className={cn('flex items-center gap-3 rounded-md border bg-surface-2 p-3 text-start transition-colors', on ? 'border-text' : 'border-line hover:border-text-muted')}>
                <span className="grid size-10 place-items-center rounded-sm bg-surface-3 font-mono text-[13px] font-semibold text-text">{l.toUpperCase()}</span>
                <span className="min-w-0 flex-1">
                  <span className="block t-label text-text" lang={l}>{native}</span>
                  <span className="block t-caption text-text-muted" dir="ltr">{sub}</span>
                </span>
                {switching === l ? <Loader2 className="size-4 animate-spin text-text-muted" /> : on ? <Check className="size-4 text-text" /> : null}
              </button>
            );
          })}
        </div>
      </SettingsCard>

      <SettingsCard title={t('language.region')} description={t('language.regionHint')}>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label={t('language.country')}>
            <Select ariaLabel={t('language.country')} value={v.region} onValueChange={(x) => form.set('region', x as RegionForm['region'])} options={REGIONS.map((r) => ({ value: r, label: names.region.of(r) ?? r }))} />
          </Field>
          <Field label={t('language.timeZone')} hint={now ? t('language.localTime', { time: new Intl.DateTimeFormat(locale === 'ar' ? 'ar-u-nu-latn' : 'en-US', { timeZone: v.timeZone, hour: 'numeric', minute: '2-digit' }).format(now) }) : ' '}>
            <Select ariaLabel={t('language.timeZone')} value={v.timeZone} onValueChange={(x) => form.set('timeZone', x as RegionForm['timeZone'])} options={TIME_ZONES.map((z) => ({ value: z, label: <span dir="ltr">{tzLabel(z)}</span> }))} />
          </Field>
          <Field label={t('language.currency')} hint={t('language.currencyHint')}>
            <Select ariaLabel={t('language.currency')} value={v.currency} onValueChange={(x) => form.set('currency', x as RegionForm['currency'])} options={CURRENCIES.map((c) => ({ value: c, label: `${c} · ${names.currency.of(c) ?? c}` }))} />
          </Field>
          <Field label={t('language.dateFormat')}>
            <Select ariaLabel={t('language.dateFormat')} value={v.dateFormat} onValueChange={(x) => form.set('dateFormat', x as RegionForm['dateFormat'])} options={DATE_FORMATS.map((f) => ({ value: f, label: t(`language.dateFormats.${f}`) }))} />
          </Field>
          <Field label={t('language.numberFormat')}>
            <Select ariaLabel={t('language.numberFormat')} value={v.numberFormat} onValueChange={(x) => form.set('numberFormat', x as RegionForm['numberFormat'])} options={NUMBER_FORMATS.map((f) => ({ value: f, label: <>{t(`language.numberFormats.${f}`)} <span className="font-mono text-text-muted" dir="ltr">{previewNumber(f, locale, 1234.5)}</span></> }))} />
          </Field>
        </div>
      </SettingsCard>

      <SettingsCard title={t('language.preview')} testId="format-preview">
        <dl className="grid gap-3 sm:grid-cols-3">
          {[
            [t('language.previewDate'), previewDate(v.dateFormat, locale, v.timeZone)],
            [t('language.previewNumber'), previewNumber(v.numberFormat, locale)],
            [t('language.previewMoney'), `${previewNumber(v.numberFormat, locale, 249)} ${v.currency}`],
          ].map(([k, val]) => (
            <div key={k} className="rounded-md bg-surface-2 p-3">
              <dt className="t-caption text-text-muted">{k}</dt>
              <dd className="mt-1 font-mono text-[15px] text-text" dir="ltr">{val}</dd>
            </div>
          ))}
        </dl>
      </SettingsCard>

      <SaveBar dirty={form.dirty} saving={update.isPending && !switching} onSave={onSave} onDiscard={form.reset} />
      {guard}
    </div>
  );
}
