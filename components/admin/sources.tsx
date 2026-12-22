'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useAdmin } from '@/lib/api/admin';
import { DataTable, ErrorState, FilterSelect, KpiCard, Mono, PageHeader, Section, Toolbar, type Column } from './kit';

type Report = {
  days: number; total: number;
  bySource: { source: string; signups: number; email: number; oauth: number }[];
  byCampaign: { source: string; medium: string | null; campaign: string; signups: number }[];
  byDay: { day: string; signups: number }[];
};

/** Admin → Sign-ups by source (UTM tags or the referring site, first touch). */
export function SourcesPage() {
  const t = useTranslations('admin.sources');
  const locale = useLocale();
  const [days, setDays] = React.useState('30');
  const q = useAdmin<Report>('sources', { days });
  const d = q.data;
  const pct = (n: number) => (d?.total ? `${Math.round((n / d.total) * 100)}%` : '—');
  const nf = new Intl.NumberFormat(locale === 'ar' ? 'ar-u-nu-latn' : 'en');
  const label = (s: string) => (t.has(`names.${s}`) ? t(`names.${s}`) : s);

  const srcCols: Column<Report['bySource'][number]>[] = [
    { key: 'source', header: t('col.source'), cell: (r) => <span className="t-label text-text">{label(r.source)}</span> },
    { key: 'signups', header: t('col.signups'), cell: (r) => <span className="font-mono">{nf.format(r.signups)}</span> },
    { key: 'share', header: t('col.share'), cell: (r) => <span className="font-mono">{pct(r.signups)}</span> },
    { key: 'email', header: t('col.email'), cell: (r) => <span className="font-mono">{nf.format(r.email)}</span> },
    { key: 'oauth', header: t('col.oauth'), cell: (r) => <span className="font-mono">{nf.format(r.oauth)}</span> },
  ];
  const campCols: Column<Report['byCampaign'][number]>[] = [
    { key: 'source', header: t('col.source'), cell: (r) => label(r.source) },
    { key: 'medium', header: t('col.medium'), cell: (r) => (r.medium ? <Mono>{r.medium}</Mono> : '—') },
    { key: 'campaign', header: t('col.campaign'), cell: (r) => <Mono className="text-text">{r.campaign}</Mono> },
    { key: 'signups', header: t('col.signups'), cell: (r) => <span className="font-mono">{nf.format(r.signups)}</span> },
  ];
  const max = Math.max(1, ...(d?.byDay.map((x) => x.signups) ?? [1]));

  return (
    <div>
      <PageHeader title={t('title')} description={t('subtitle')} />
      <Toolbar>
        <FilterSelect label={t('period')} value={days} onChange={setDays} options={['7', '30', '90', '365'].map((v) => ({ value: v, label: t('days', { n: Number(v) }) }))} />
      </Toolbar>
      {q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : null}
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4" data-testid="sources-kpis">
        <KpiCard label={t('kpi.total')} value={d ? nf.format(d.total) : '—'} />
        <KpiCard label={t('kpi.top')} value={d?.bySource[0] ? label(d.bySource[0].source) : '—'} />
        <KpiCard label={t('kpi.sources')} value={d ? nf.format(d.bySource.length) : '—'} />
        <KpiCard label={t('kpi.campaigns')} value={d ? nf.format(d.byCampaign.length) : '—'} />
      </div>
      {d?.byDay.length ? (
        <Section title={t('perDay')} className="mb-4">
          <div className="flex h-24 items-end gap-0.5" role="img" aria-label={t('perDay')}>
            {d.byDay.map((x) => <div key={x.day} title={`${x.day}: ${x.signups}`} className="min-w-[3px] flex-1 rounded-t-sm bg-ember" style={{ height: `${Math.max(4, (x.signups / max) * 100)}%` }} />)}
          </div>
        </Section>
      ) : null}
      <Section title={t('bySource')} className="mb-4">
        <DataTable columns={srcCols} rows={d?.bySource} rowKey={(r) => r.source} loading={!d && !q.isError} empty={t('empty')} minWidth={520} testId="sources-table" />
      </Section>
      <Section title={t('byCampaign')}>
        <DataTable columns={campCols} rows={d?.byCampaign} rowKey={(r) => `${r.source}|${r.medium}|${r.campaign}`} loading={!d && !q.isError} empty={t('emptyCampaign')} minWidth={520} />
        <p className="mt-3 t-caption text-text-muted">{t('note')}</p>
      </Section>
    </div>
  );
}
