'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Check, Gift, RotateCcw, X } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/card';
import { Tabs } from '@/components/ui/tabs';
import { Stars } from '@/components/reviews/stars';
import { useAdmin, useAdminAction } from '@/lib/api/admin';
import type { AdminReview, ReviewStatus } from '@/lib/server/reviews';
import { ErrorState, KpiCard, PageHeader, When } from './kit';

type Data = {
  items: AdminReview[];
  counts: Record<ReviewStatus, number>;
  reward: { open: boolean; on: boolean; given: number; cap: number; amount: number };
};

/**
 * Admin → Reviews: approve or reject what customers wrote (their words are never edited here). Only reviews that are
 * approved AND whose author agreed to publish appear on the site. Shows the reward counter (n of 100) and the switch.
 */
export function ReviewsAdminPage() {
  const t = useTranslations('admin.reviews');
  const locale = useLocale();
  const [tab, setTab] = React.useState<ReviewStatus>('pending');
  const q = useAdmin<Data>('reviews', { status: tab });
  const act = useAdminAction<{ id: string; status: ReviewStatus }>((v) => ({ path: 'reviews', body: v }), { success: (_r, v) => t(`done.${v.status}`) });
  const d = q.data;
  const nf = new Intl.NumberFormat(locale === 'ar' ? 'ar-u-nu-latn' : 'en');

  return (
    <div>
      <PageHeader title={t('title')} description={t('subtitle')} />
      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <KpiCard
          label={t('kpi.rewards')}
          value={d ? <span data-testid="reviews-reward-count">{nf.format(d.reward.given)} / {nf.format(d.reward.cap)}</span> : '—'}
          hint={d ? (d.reward.on ? (d.reward.open ? t('kpi.rewardOpen', { n: d.reward.amount }) : t('kpi.rewardFull')) : t('kpi.rewardOff')) : undefined}
          icon={<Gift className="size-4" />}
          tone={d && d.reward.on && !d.reward.open ? 'warning' : undefined}
        />
        <KpiCard label={t('kpi.pending')} value={d ? nf.format(d.counts.pending) : '—'} tone={d && d.counts.pending > 0 ? 'warning' : undefined} />
        <KpiCard label={t('kpi.published')} value={d ? nf.format(d.counts.approved) : '—'} />
      </div>
      <p className="mb-4 t-caption text-text-muted">
        {t('switchNote')} <Link href="/admin/flags" className="underline underline-offset-4 hover:text-text">{t('switchLink')}</Link>
      </p>
      <Tabs
        className="mb-4"
        value={tab}
        onChange={setTab}
        layoutId="reviews-tabs"
        items={[
          { value: 'pending', label: t('tabs.pending'), count: d?.counts.pending },
          { value: 'approved', label: t('tabs.approved'), count: d?.counts.approved },
          { value: 'rejected', label: t('tabs.rejected'), count: d?.counts.rejected },
        ]}
      />
      {q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : !d ? (
        <div className="flex flex-col gap-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-28 rounded-lg" />)}</div>
      ) : d.items.length ? (
        <ul className="flex flex-col gap-2" data-testid="admin-reviews">
          {d.items.map((r) => (
            <li key={r.id} className="flex flex-col gap-3 rounded-lg border border-line bg-surface-1 p-4 md:flex-row md:items-start">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Stars value={r.stars} label={t('stars', { n: r.stars })} />
                  <span dir="auto" className="t-label text-text">{r.name}</span>
                  {r.role ? <span dir="auto" className="t-caption text-text-muted">· {r.role}</span> : null}
                  {r.rewardGiven ? <Badge variant="new">{t('rewarded')}</Badge> : null}
                  {!r.consent ? <Badge variant="danger">{t('noConsent')}</Badge> : null}
                </div>
                {r.text ? <p dir="auto" className="mt-2 whitespace-pre-line text-start t-body text-text">{r.text}</p> : <p className="mt-2 t-body text-text-muted">{t('noText')}</p>}
                <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 t-caption text-text-muted">
                  <Link href={`/admin/users/${r.userId}`} className="hover:text-text">{t('account')}</Link>
                  {r.source ? <span>· {t(`source.${r.source}`)}</span> : null}
                  {r.locale ? <span>· {r.locale === 'ar' ? 'العربية' : 'English'}</span> : null}
                  <span>·</span><When iso={r.createdAt} relative />
                </div>
              </div>
              <div className="flex shrink-0 flex-wrap gap-1.5">
                {r.status !== 'approved' ? <Button size="sm" variant="secondary" disabled={act.isPending} onClick={() => act.mutate({ id: r.id, status: 'approved' })} data-testid="review-approve"><Check />{t('approve')}</Button> : null}
                {r.status !== 'rejected' ? <Button size="sm" variant="outline" disabled={act.isPending} onClick={() => act.mutate({ id: r.id, status: 'rejected' })} data-testid="review-reject"><X />{t('reject')}</Button> : null}
                {r.status !== 'pending' ? <Button size="sm" variant="ghost" disabled={act.isPending} onClick={() => act.mutate({ id: r.id, status: 'pending' })}><RotateCcw />{t('backToPending')}</Button> : null}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-lg border border-line bg-surface-1 px-6 py-10 text-center t-body text-text-muted">{t(`empty.${tab}`)}</p>
      )}
    </div>
  );
}
