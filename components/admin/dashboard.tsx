'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { AlertTriangle, ArrowRight, Coins, Percent, Server, Sparkles, UserPlus, Wallet } from 'lucide-react';
import {
  Bar, BarChart, CartesianGrid, Cell, ComposedChart, Legend, Line, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { Link } from '@/i18n/navigation';
import { Segmented } from '@/components/ui/controls';
import { Skeleton } from '@/components/ui/card';
import { useAdmin, type DashboardData } from '@/lib/api/admin';
import { fmtDate, fmtNumber } from '@/lib/utils';
import { DemoNote, ErrorState, KpiCard, Mono, PageHeader, Section, When, pct, usd } from './kit';

// Chart colours come only from brand tokens (CSS variables) — no hex values.
const C = { text: 'var(--text)', muted: 'var(--text-muted)', ultra: 'var(--ultra)', line: 'var(--line)', success: 'var(--success)', warning: 'var(--warning)', surface: 'var(--surface-3)' };
const KIND_COLORS: Record<string, string> = { image: C.ultra, video: C.text, audio: C.warning };
const tooltipProps = {
  contentStyle: { background: 'var(--surface-3)', border: '1px solid var(--line)', borderRadius: 8, color: 'var(--text)', fontSize: 12 },
  labelStyle: { color: 'var(--text-muted)' },
  itemStyle: { color: 'var(--text)' },
  cursor: { fill: 'color-mix(in oklab, var(--text) 6%, transparent)' },
};
const axis = { stroke: C.muted, tick: { fill: C.muted, fontSize: 11 }, tickLine: false, axisLine: { stroke: C.line } } as const;

function ChartBox({ children, height = 260 }: { children: React.ReactElement; height?: number }) {
  return (
    <div style={{ height }} className="w-full min-w-0" dir="ltr">
      <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 600, height }}>{children}</ResponsiveContainer>
    </div>
  );
}

export function Dashboard() {
  const t = useTranslations('admin.dashboard');
  const locale = useLocale();
  const [days, setDays] = React.useState(30);
  const q = useAdmin<DashboardData>('stats', { days });
  const d = q.data;
  const k = d?.kpis;
  const series = React.useMemo(() => (d?.series ?? []).map((s) => ({ ...s, label: fmtDate(`${s.date}T12:00:00Z`, locale, { month: 'short', day: 'numeric' }) })), [d, locale]);
  const kinds = (d?.kinds ?? []).map((x) => ({ ...x, name: t(`kinds.${x.kind}`) }));
  const kindTotal = kinds.reduce((s, x) => s + x.count, 0);

  return (
    <div>
      <PageHeader
        title={t('title')}
        description={<span className="inline-flex flex-wrap items-center gap-2">{t('subtitle')} <DemoNote /></span>}
        actions={<Segmented ariaLabel={t('range')} value={days} onChange={setDays} options={[7, 30, 90].map((n) => ({ value: n, label: t('days', { n }) }))} layoutId="dash-range" />}
      />
      {q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : null}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6" data-testid="admin-kpis">
        {!k ? Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-[104px] rounded-lg" />) : (
          <>
            <KpiCard label={t('kpi.revenue')} value={usd(k.revenue, locale, 0)} hint={t('kpi.revenueHint', { n: days })} icon={<Wallet />} />
            <KpiCard label={t('kpi.providerCost')} value={usd(k.providerCost, locale)} hint={t('kpi.providerCostHint')} icon={<Server />} />
            <KpiCard label={t('kpi.grossMargin')} value={pct(k.grossMargin)} tone={k.grossMargin >= 0.5 ? 'success' : k.grossMargin >= 0.2 ? 'warning' : 'danger'} hint={t('kpi.grossMarginHint')} icon={<Percent />} />
            <KpiCard label={t('kpi.newUsers')} value={fmtNumber(k.newUsers7d, locale)} hint={t('kpi.newUsersHint', { total: fmtNumber(k.totalUsers, locale) })} icon={<UserPlus />} />
            <KpiCard label={t('kpi.todayGens')} value={fmtNumber(k.todayGenerations, locale)} hint={t('kpi.todayGensHint', { n: fmtNumber(k.generations, locale), days })} icon={<Sparkles />} />
            <KpiCard label={t('kpi.failureRate')} value={pct(k.failureRate)} tone={k.failureRate < 0.05 ? 'success' : k.failureRate < 0.15 ? 'warning' : 'danger'} hint={t('kpi.failureRateHint')} icon={<AlertTriangle />} />
          </>
        )}
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Section title={t('charts.revenueGens')} className="xl:col-span-2">
          {!d ? <Skeleton className="h-[260px]" /> : (
            <ChartBox>
              <ComposedChart data={series} margin={{ top: 8, right: 4, left: -8, bottom: 0 }}>
                <CartesianGrid stroke={C.line} strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" {...axis} minTickGap={16} />
                <YAxis yAxisId="l" {...axis} width={44} tickFormatter={(v: number) => `$${v}`} />
                <YAxis yAxisId="r" orientation="right" {...axis} width={32} allowDecimals={false} />
                <Tooltip {...tooltipProps} />
                <Legend wrapperStyle={{ fontSize: 12, color: 'var(--text-muted)' }} />
                <Bar yAxisId="r" dataKey="gens" name={t('charts.gens')} fill={C.muted} fillOpacity={0.35} radius={[4, 4, 0, 0]} maxBarSize={18} />
                <Line yAxisId="l" type="monotone" dataKey="revenue" name={t('charts.revenue')} stroke={C.text} strokeWidth={2} dot={false} />
                <Line yAxisId="l" type="monotone" dataKey="cost" name={t('charts.cost')} stroke={C.ultra} strokeWidth={2} dot={false} strokeDasharray="4 3" />
              </ComposedChart>
            </ChartBox>
          )}
        </Section>
        <Section title={t('charts.kindSplit')}>
          {!d ? <Skeleton className="h-[260px]" /> : (
            <div className="flex flex-col items-center gap-3">
              <ChartBox height={190}>
                <PieChart>
                  <Pie isAnimationActive={false} data={kinds} dataKey="count" nameKey="name" innerRadius={52} outerRadius={80} paddingAngle={2} stroke="var(--surface-1)">
                    {kinds.map((x) => <Cell key={x.kind} fill={KIND_COLORS[x.kind]} />)}
                  </Pie>
                  <Tooltip {...tooltipProps} />
                </PieChart>
              </ChartBox>
              <ul className="flex w-full flex-wrap justify-center gap-x-4 gap-y-1 t-caption">
                {kinds.map((x) => (
                  <li key={x.kind} className="flex items-center gap-1.5 text-text-muted">
                    <span className="size-2.5 rounded-full" style={{ background: KIND_COLORS[x.kind] }} />
                    {x.name} <span className="font-mono text-text">{kindTotal ? pct(x.count / kindTotal, 0) : '0%'}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Section>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Section title={t('charts.topModels')} className="xl:col-span-2">
          {!d ? <Skeleton className="h-[240px]" /> : (
            <ChartBox height={240}>
              <BarChart data={d.topModels} layout="vertical" margin={{ top: 0, right: 16, left: 8, bottom: 0 }}>
                <CartesianGrid stroke={C.line} strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" {...axis} allowDecimals={false} />
                <YAxis type="category" dataKey="name" {...axis} width={110} />
                <Tooltip {...tooltipProps} />
                <Bar dataKey="count" name={t('charts.gens')} fill={C.ultra} radius={[0, 4, 4, 0]} maxBarSize={22} />
              </BarChart>
            </ChartBox>
          )}
        </Section>
        <div className="flex flex-col gap-4">
          <Section title={t('queue.title')}>
            <div className="grid grid-cols-2 gap-2">
              <Link href="/admin/moderation" className="rounded-md bg-surface-2 p-3 hover:bg-surface-3">
                <div className="t-caption text-text-muted">{t('queue.reports')}</div>
                <div className="mt-1 font-mono text-[22px] font-semibold">{k ? k.pendingReports : '–'}</div>
              </Link>
              <Link href="/admin/support" className="rounded-md bg-surface-2 p-3 hover:bg-surface-3">
                <div className="t-caption text-text-muted">{t('queue.tickets')}</div>
                <div className="mt-1 font-mono text-[22px] font-semibold">{k ? k.openTickets : '–'}</div>
              </Link>
            </div>
          </Section>
          <Section title={t('recentAudit')} actions={<Link href="/admin/audit" className="inline-flex items-center gap-1 t-caption text-text-muted hover:text-text">{t('viewAll')}<ArrowRight className="size-3.5 rtl:-scale-x-100" /></Link>}>
            <ul className="flex flex-col divide-y divide-line">
              {(d?.recentAudit ?? []).map((a) => (
                <li key={a.id} className="flex min-w-0 items-center justify-between gap-2 py-2 t-caption">
                  <span className="min-w-0 truncate"><Mono className="text-text">{a.action}</Mono> <span className="text-text-muted">· {a.target}</span></span>
                  <When iso={a.createdAt} relative />
                </li>
              ))}
              {d && !d.recentAudit.length ? <li className="py-2 t-caption text-text-muted">{t('noAudit')}</li> : null}
            </ul>
          </Section>
        </div>
      </div>
      <p className="mt-4 flex items-center gap-1.5 t-caption text-text-muted"><Coins className="size-3.5" />{t('footnote')}</p>
    </div>
  );
}
