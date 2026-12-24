'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { useQuery } from '@tanstack/react-query';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/card';
import { SettingsCard } from '@/components/settings/kit';
import { api } from '@/lib/api/client';
import type { MyReview } from '@/lib/server/reviews';
import { ReviewButton } from './review-button';
import { Stars } from './stars';

type Data = { review: MyReview; rewardOpen: boolean; rewardAmount: number };

/** Settings → Profile: the person's own review (status, reward) or the button to write one. */
export function MyReviewCard() {
  const t = useTranslations('reviews');
  const q = useQuery<Data>({ queryKey: ['reviews', 'me'], queryFn: () => api<Data>('/api/reviews/me') });
  const r = q.data?.review;
  return (
    <SettingsCard title={t('mine.title')} description={t('mine.description')} testId="my-review">
      {q.isError ? (
        <div className="flex flex-wrap items-center gap-3">
          <p className="t-body text-danger" role="alert">{t('mine.loadError')}</p>
          <Button variant="secondary" onClick={() => q.refetch()}>{t('page.retry')}</Button>
        </div>
      ) : !q.data ? (
        <Skeleton className="h-16 rounded-md" />
      ) : r ? (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Stars value={r.stars} label={t('section.stars', { n: r.stars })} />
            <Badge variant={r.status === 'approved' ? 'success' : r.status === 'rejected' ? 'neutral' : 'warning'} data-testid="my-review-status">{t(`mine.status.${r.status}`)}</Badge>
          </div>
          {r.text ? <p dir="auto" className="whitespace-pre-line text-start t-body text-text">{r.text}</p> : null}
          <p dir="auto" className="t-caption text-text-muted">{r.role ? `${r.name} · ${r.role}` : r.name}</p>
          {r.rewardGiven ? <p className="t-caption text-success">{t('mine.rewardGiven', { n: q.data.rewardAmount })}</p> : null}
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <p className="t-body text-text-muted">{t('mine.none')}</p>
          <ReviewButton label={t('section.add')} rewardOpen={q.data.rewardOpen} rewardAmount={q.data.rewardAmount} source="account" variant="secondary" testId="my-review-add" />
          {q.data.rewardOpen ? <p className="basis-full t-caption text-text-muted">{t('section.inviteReward', { n: q.data.rewardAmount })}</p> : null}
        </div>
      )}
    </SettingsCard>
  );
}
