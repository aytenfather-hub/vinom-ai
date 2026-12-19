import { alternatesFor } from '@/i18n/routing';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { getSessionUser } from '@/lib/server/session';
import { getExploreItem, relatedExplore } from '@/lib/server/community';
import { ExploreDetailPanel, ExploreHero } from '@/components/community/explore-detail';
import { RelatedGrid } from '@/components/community/related-grid';
import { Link } from '@/i18n/navigation';

type Props = { params: Promise<{ locale: string; id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, id } = await params;
  const t = await getTranslations({ locale, namespace: 'explore' });
  const item = getExploreItem(id);
  if (!item) return { title: t('notFound') };
  return {
    title: `${item.title} — ${item.author.displayName}`,
    description: item.prompt.slice(0, 160),
    openGraph: item.thumbUrl ? { images: [item.thumbUrl] } : undefined,
    alternates: alternatesFor(locale, `/explore/${id}`),
  };
}

export default async function ExploreItemPage({ params }: Props) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const viewer = await getSessionUser();
  const item = getExploreItem(id, viewer?.id);
  if (!item) notFound();
  const t = await getTranslations('explore');
  const related = relatedExplore(item, viewer?.id, 8);

  return (
    <div className="container-page pb-16 pt-6 md:pt-8">
      <Link href="/explore" className="mb-5 inline-flex min-h-10 items-center gap-2 rounded-md t-label text-text-muted hover:text-text" data-testid="explore-back">
        <ArrowLeft className="size-4 rtl:-scale-x-100" />
        {t('backToExplore')}
      </Link>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-10">
        <ExploreHero item={item} />
        <ExploreDetailPanel item={item} />
      </div>
      {related.length ? (
        <section aria-labelledby="more-like-this" className="mt-14 md:mt-20">
          <h2 id="more-like-this" className="mb-5 t-display-m">{t('moreLikeThis')}</h2>
          <RelatedGrid items={related} />
        </section>
      ) : null}
    </div>
  );
}
