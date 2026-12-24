'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api/client';
import type { PublicReview } from '@/lib/server/reviews';
import { ReviewCard } from './review-card';

/** «عرض المزيد» on /reviews: the next 12 published reviews each time, with loading and error states. */
export function MoreReviews({ start, total }: { start: number; total: number }) {
  const t = useTranslations('reviews');
  const [items, setItems] = React.useState<PublicReview[]>([]);
  const [state, setState] = React.useState<'idle' | 'loading' | 'error'>('idle');
  const [left, setLeft] = React.useState(total - start);
  const load = () => {
    setState('loading');
    api<{ items: PublicReview[]; total: number }>(`/api/reviews?offset=${start + items.length}`)
      .then((r) => { setItems((x) => [...x, ...r.items]); setLeft(r.total - start - items.length - r.items.length); setState('idle'); })
      .catch(() => setState('error'));
  };
  return (
    <>
      {items.length ? (
        <ul className="columns-1 gap-4 md:columns-2 lg:columns-3 [&>*]:mb-4">
          {items.map((r) => <li key={r.id} className="break-inside-avoid"><ReviewCard review={r} starsLabel={t('section.stars', { n: r.stars })} /></li>)}
        </ul>
      ) : null}
      <div className="mt-4 flex flex-col items-center gap-2" aria-live="polite">
        {state === 'error' ? <p className="t-body text-danger" role="alert">{t('page.error')}</p> : null}
        {left > 0 ? (
          <Button variant="secondary" size="lg" onClick={load} disabled={state === 'loading'} data-testid="reviews-more">
            {state === 'loading' ? t('page.loading') : state === 'error' ? t('page.retry') : t('page.more')}
          </Button>
        ) : null}
      </div>
    </>
  );
}
