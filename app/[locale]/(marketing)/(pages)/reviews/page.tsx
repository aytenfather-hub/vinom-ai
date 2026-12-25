import { alternatesFor } from '@/i18n/routing';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { PageHero } from '@/components/content/page-hero';
import { ReviewButton } from '@/components/reviews/review-button';
import { ReviewCard } from '@/components/reviews/review-card';
import { MoreReviews } from '@/components/reviews/more-reviews';
import { publicReviews, rewardState } from '@/lib/server/reviews';
import { REVIEW_REWARD, REVIEW_REWARD_CAP } from '@/config/reviews';

type Props = { params: Promise<{ locale: string }> };
const FIRST = 12;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'reviews.page' });
  return { title: t('title'), description: t('subtitle'), alternates: alternatesFor(locale, '/reviews') };
}

/** Every published review: approved by the team AND agreed to by its author. Newest first, 12 at a time. */
export default async function ReviewsPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('reviews');
  const [list, reward] = await Promise.all([
    publicReviews(FIRST).catch(() => ({ items: [], total: 0 })),
    rewardState().catch(() => ({ open: false, on: false, given: 0, cap: REVIEW_REWARD_CAP, amount: REVIEW_REWARD })),
  ]);
  return (
    <>
      <PageHero
        eyebrow={t('section.eyebrow')}
        title={t('page.title')}
        lede={t('page.subtitle')}
        actions={<ReviewButton label={t('section.add')} rewardOpen={reward.open} rewardAmount={reward.amount} />}
      />
      <div className="container-page pb-20 pt-4">
        {reward.open ? <p className="mb-6 t-body text-text-muted">{t('section.inviteReward', { n: reward.amount })} <span className="t-caption">{t('section.rewardNote', { cap: reward.cap })}</span></p> : null}
        {list.items.length ? (
          <>
            <p className="mb-4 t-label text-text-muted" data-testid="reviews-count">{t('page.count', { n: list.total })}</p>
            <ul className="columns-1 gap-4 md:columns-2 lg:columns-3 [&>*]:mb-4" data-testid="reviews-list">
              {list.items.map((r) => <li key={r.id} className="break-inside-avoid"><ReviewCard review={r} starsLabel={t('section.stars', { n: r.stars })} /></li>)}
            </ul>
            {list.total > list.items.length ? <MoreReviews start={list.items.length} total={list.total} /> : null}
          </>
        ) : (
          <p className="rounded-lg border border-line bg-surface-1 px-6 py-12 text-center t-body-l text-text-muted" data-testid="reviews-empty">{t('page.empty')}</p>
        )}
      </div>
    </>
  );
}
