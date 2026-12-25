'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Bar, BarChart, CartesianGrid, LabelList, Tooltip, XAxis, YAxis } from 'recharts';
import { BellRing, Plus, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Field, Input } from '@/components/ui/input';
import { Segmented, Switch } from '@/components/ui/controls';
import { NumberRoll } from '@/components/ui/number-roll';
import { Credits, Spark } from '@/components/ui/spark';
import { EmptyState } from '@/components/ui/empty-state';
import { useLedger, useMe } from '@/lib/api/hooks';
import { useSettings, useUpdatePreferences, useUsage } from '@/lib/api/settings';
import { useUi } from '@/lib/stores/ui';
import type { LedgerEntry } from '@/lib/types';
import { z } from 'zod';
import { SaveBar, SectionHeader, SectionSkeleton, SettingRow, SettingsCard, useErrorText, useSaver, useSettingsForm, useUnsavedGuard } from './kit';
import { cn, fmtDate, fmtNumber } from '@/lib/utils';
import { useSystemText } from '@/lib/i18n/system-text';

import { useSessionState } from '@/lib/use-session-state';
import { usePaymentsLive } from '@/lib/use-payments';
const alertSchema = z.object({
  lowCreditAlert: z.boolean(),
  lowCreditThreshold: z.number({ error: 'int' }).int('int').min(0, 'min0').max(100000, 'tooLarge'),
});
type AlertForm = z.infer<typeof alertSchema>;

function ChartTooltip({ active, payload, label }: { active?: boolean; payload?: { value: number }[]; label?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-sm border border-line bg-surface-3 px-2.5 py-1.5 shadow-pop">
      <div className="t-caption text-text-muted">{label}</div>
      <Credits value={payload[0].value} className="text-text" />
    </div>
  );
}

function HBarChart({ data, label }: { data: { label: string; credits: number }[]; label: string }) {
  // Charts stay LTR in both locales (axis + value labels read naturally; Arabic tick text still renders RTL).
  const height = Math.max(120, data.length * 36 + 16);
  return (
    <div role="img" aria-label={label} className="w-full" dir="ltr">
      <BarChart layout="vertical" data={data} responsive style={{ width: '100%', height }} margin={{ top: 4, right: 48, bottom: 4, left: 8 }}>
        <XAxis type="number" hide />
        <YAxis type="category" dataKey="label" width={120} axisLine={false} tickLine={false} tick={{ fill: 'var(--text-muted)', fontSize: 12 }} />
        <Tooltip cursor={{ fill: 'var(--surface-2)' }} content={<ChartTooltip />} />
        <Bar dataKey="credits" fill="var(--ultra)" radius={[0, 6, 6, 0]} barSize={18} isAnimationActive={false}>
          <LabelList dataKey="credits" position="right" fill="var(--text)" fontSize={12} fontFamily="var(--font-mono, monospace)" />
        </Bar>
      </BarChart>
    </div>
  );
}

function DayChart({ data, label }: { data: { label: string; credits: number }[]; label: string }) {
  return (
    <div role="img" aria-label={label} className="w-full" dir="ltr">
      <BarChart data={data} responsive style={{ width: '100%', height: 180 }} margin={{ top: 8, right: 8, bottom: 0, left: 8 }}>
        <CartesianGrid vertical={false} stroke="var(--line)" />
        <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: 'var(--text-muted)', fontSize: 11 }} interval="preserveStartEnd" />
        <YAxis hide />
        <Tooltip cursor={{ fill: 'var(--surface-2)' }} content={<ChartTooltip />} />
        <Bar dataKey="credits" fill="var(--text-muted)" radius={[4, 4, 0, 0]} isAnimationActive={false} />
      </BarChart>
    </div>
  );
}

function AlertCard({ source }: { source: AlertForm }) {
  const t = useTranslations('settings');
  const err = useErrorText();
  const save = useSaver();
  const update = useUpdatePreferences();
  const form = useSettingsForm<AlertForm>(source, alertSchema);
  const guard = useUnsavedGuard(form.dirty);
  if (!form.values) return null;
  const v = form.values;
  const onSave = async () => {
    const data = form.validate();
    if (!data) return;
    const r = await save(() => update.mutateAsync(data), { success: t('credits.alertSaved'), onFieldError: form.setFieldError });
    if (r) form.commit(data);
  };
  return (
    <SettingsCard title={<span className="inline-flex items-center gap-2"><BellRing className="size-4" />{t('credits.alert')}</span>} description={t('credits.alertHint')} testId="credits-alert">
      <SettingRow label={t('credits.alertToggle')} htmlFor="lc-on">
        <Switch id="lc-on" checked={v.lowCreditAlert} onCheckedChange={(c) => form.set('lowCreditAlert', c)} data-testid="low-credit-toggle" />
      </SettingRow>
      <div className="border-t border-line pt-3.5">
        <Field label={t('credits.threshold')} htmlFor="lc-th" error={err(form.errors.lowCreditThreshold)} hint={t('credits.thresholdHint', { n: Number.isFinite(v.lowCreditThreshold) ? v.lowCreditThreshold : 0 })}>
          <div className="relative max-w-48">
            <Spark className="pointer-events-none absolute start-3 top-1/2 size-3.5 -translate-y-1/2 text-ember-ink" />
            <Input id="lc-th" type="number" inputMode="numeric" min={0} step={10} dir="ltr" className="ps-9 text-start font-mono" disabled={!v.lowCreditAlert}
              value={Number.isFinite(v.lowCreditThreshold) ? v.lowCreditThreshold : ''} onChange={(e) => form.set('lowCreditThreshold', e.target.value === '' ? Number.NaN : Number(e.target.value))} aria-invalid={!!form.errors.lowCreditThreshold} data-testid="low-credit-threshold" />
          </div>
        </Field>
      </div>
      <SaveBar dirty={form.dirty} saving={update.isPending} onSave={onSave} onDiscard={form.reset} />
      {guard}
    </SettingsCard>
  );
}

const KIND_FILTERS = ['all', 'spend', 'refund', 'purchase', 'subscription'] as const;

export function CreditsSection() {
  const canPay = usePaymentsLive();
  const t = useTranslations('settings');
  const tc = useTranslations('credits');
  const sys = useSystemText();
  const locale = useLocale();
  const openModal = useUi((s) => s.openModal);
  const { data: me } = useMe();
  const { data: settings } = useSettings();
  const [days, setDays] = React.useState<7 | 30 | 90>(30);
  const usage = useUsage(days);
  const [kind, setKind] = useSessionState<(typeof KIND_FILTERS)[number]>('kind', 'all');
  const ledger = useLedger(kind === 'all' ? undefined : kind);
  const [limit, setLimit] = React.useState(15);
  React.useEffect(() => setLimit(15), [kind]);

  if (!me || !settings) return <><SectionHeader title={t('nav.credits')} description={t('credits.subtitle')} /><SectionSkeleton /></>;
  const w = me.wallet;
  const low = settings.lowCreditAlert && w.balance <= me.preferences.lowCreditThreshold;
  const toolLabel = (k: string) => (t.has(`credits.tools.${k}`) ? t(`credits.tools.${k}`) : k);

  const statusBadge = (l: LedgerEntry) => {
    if (l.kind === 'refund') return <Badge variant="success"><RotateCcw className="size-3" />{tc('ledger.refund')}</Badge>;
    if (l.status === 'reversed') return <Badge variant="warning"><RotateCcw className="size-3" />{t('credits.refundedSpend')}</Badge>;
    if (l.status === 'pending') return <Badge variant="neutral">{tc('ledger.pending')}</Badge>;
    return <Badge variant="outline">{tc('ledger.settled')}</Badge>;
  };
  const rows = ledger.data ?? [];

  return (
    <div className="flex flex-col gap-4">
      <SectionHeader title={t('nav.credits')} description={t('credits.subtitle')} />

      <SettingsCard testId="credits-balance">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="t-caption text-text-muted">{t('credits.balance')}</p>
            <div className="mt-1 flex items-center gap-2">
              <Spark className="size-7 text-ember-ink" />
              <NumberRoll value={w.balance} className="font-mono text-[40px] font-semibold leading-none text-text" />
            </div>
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 t-caption text-text-muted">
              <span>{t('credits.held')}: <Credits value={fmtNumber(w.held, locale)} className="text-text" /></span>
              <span>{t('credits.lifetime')}: <Credits value={fmtNumber(w.lifetimeSpent, locale)} className="text-text" /></span>
              <span>{me.plan.monthlyCredits ? t('credits.planGrant', { n: fmtNumber(me.plan.monthlyCredits, locale) }) : t('credits.dailyGrant', { n: me.plan.trialCredits ?? me.plan.dailyFreeCredits ?? 0 })}</span>
            </div>
            {low ? <p className="mt-2 inline-flex items-center gap-1.5 t-caption text-warning" role="status"><BellRing className="size-3.5" />{t('credits.lowNow', { n: me.preferences.lowCreditThreshold })}</p> : null}
          </div>
          {canPay ? <Button variant="primary" onClick={() => openModal('topup')} data-testid="credits-topup"><Plus />{t('credits.topUp')}</Button> : null}
        </div>
      </SettingsCard>

      <SettingsCard
        title={t('credits.usage')}
        description={usage.data ? t('credits.usageSummary', { credits: fmtNumber(usage.data.total, locale), n: usage.data.generations, refunded: fmtNumber(usage.data.refunded, locale) }) : ' '}
        actions={<Segmented<7 | 30 | 90> size="sm" value={days} onChange={setDays} ariaLabel={t('credits.period')} options={[7, 30, 90].map((d) => ({ value: d as 7 | 30 | 90, label: t('credits.days', { n: d }) }))} />}
        testId="credits-usage"
      >
        {usage.isLoading || !usage.data ? <div className="h-60" /> : usage.data.generations === 0 ? (
          <EmptyState title={t('credits.noUsage')} description={t('credits.noUsageHint')} />
        ) : (
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="min-w-0">
              <h3 className="mb-2 t-label text-text">{t('credits.byTool')}</h3>
              <HBarChart label={t('credits.byTool')} data={usage.data.byTool.map((x) => ({ label: toolLabel(x.key), credits: x.credits }))} />
            </div>
            <div className="min-w-0">
              <h3 className="mb-2 t-label text-text">{t('credits.byModel')}</h3>
              <HBarChart label={t('credits.byModel')} data={usage.data.byModel.map((x) => ({ label: x.name === x.key && x.key.includes('.') ? toolLabel(x.key.split('.')[0]) : x.name, credits: x.credits }))} />
            </div>
            <div className="min-w-0 lg:col-span-2">
              <h3 className="mb-2 t-label text-text">{t('credits.byDay')}</h3>
              <DayChart label={t('credits.byDay')} data={usage.data.byDay.map((d) => ({ label: fmtDate(`${d.date}T12:00:00Z`, locale, { month: 'short', day: 'numeric' }), credits: d.credits }))} />
            </div>
          </div>
        )}
      </SettingsCard>

      <AlertCard source={{ lowCreditAlert: settings.lowCreditAlert, lowCreditThreshold: me.preferences.lowCreditThreshold }} />

      <SettingsCard
        title={t('credits.ledger')}
        description={t('credits.ledgerHint')}
        bodyClassName="px-0 md:px-0"
        testId="credits-ledger"
      >
        <div className="no-scrollbar mb-3 overflow-x-auto px-4 md:px-6">
          <Segmented size="sm" value={kind} onChange={setKind} ariaLabel={t('credits.filter')} className="flex-nowrap" options={KIND_FILTERS.map((k) => ({ value: k, label: k === 'all' ? t('credits.all') : tc(`ledger.${k}`) }))} />
        </div>
        {ledger.isLoading ? <div className="h-40" /> : rows.length === 0 ? <p className="px-4 t-body text-text-muted md:px-6">{t('credits.noLedger')}</p> : (
          <ul className="flex flex-col" data-testid="ledger-list">
            {rows.slice(0, limit).map((l) => (
              <li key={l.id} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 border-t border-line px-4 py-3 md:grid-cols-[150px_1fr_auto_auto] md:px-6" data-testid="ledger-row">
                <span className="t-caption text-text-muted md:order-none max-md:col-span-2">{fmtDate(l.createdAt, locale, { dateStyle: 'medium', timeStyle: 'short' })}</span>
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <Badge variant={l.kind === 'spend' ? 'neutral' : l.kind === 'refund' ? 'success' : 'pro'}>{tc(`ledger.${l.kind}`)}</Badge>
                  <span className="min-w-0 truncate t-body text-text" dir="auto">{sys(l.description)}</span>
                </div>
                <div className="max-md:col-start-1 max-md:row-start-3">{statusBadge(l)}</div>
                <span className={cn('justify-self-end font-mono text-[14px] tabular-nums max-md:col-start-2 max-md:row-start-2', l.amount > 0 ? 'text-success' : 'text-text', l.status === 'reversed' && 'line-through opacity-60')} dir="ltr">
                  {l.amount > 0 ? '+' : '−'}<Spark className="mx-0.5 size-3" />{fmtNumber(Math.abs(l.amount), locale)}
                </span>
              </li>
            ))}
          </ul>
        )}
        {rows.length > limit ? (
          <div className="px-4 pt-3 md:px-6"><Button size="sm" variant="ghost" onClick={() => setLimit((n) => n + 25)} data-testid="ledger-more">{t('credits.showMore', { n: rows.length - limit })}</Button></div>
        ) : null}
      </SettingsCard>
    </div>
  );
}
