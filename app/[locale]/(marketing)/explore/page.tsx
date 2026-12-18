import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { getSessionUser } from '@/lib/server/session';
import { queryExplore } from '@/lib/server/community';
import { EXPLORE_PAGE_SIZE } from '@/components/community/constants';
import { ExploreGallery } from '@/components/community/explore-gallery';
import { PageHero } from '@/components/content/page-hero';
import { Button } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'explore' });
  return { title: t('meta.title'), description: t('meta.description'), alternates: { canonical: locale === 'ar' ? '/ar/explore' : '/explore', languages: { en: '/explore', ar: '/ar/explore' } } };
}

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';

export default async function ExplorePage({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const t = await getTranslations('explore');
  const kindRaw = one(sp.kind);
  const kind = (['image', 'video', 'audio'] as const).find((k) => k === kindRaw) ?? 'all';
  const sort = one(sp.sort) === 'top' ? 'top' : 'latest';
  const model = one(sp.model).slice(0, 40);
  const q = one(sp.q).slice(0, 80);
  const viewer = await getSessionUser();
  const initialPage = queryExplore({ kind: kind === 'all' ? undefined : kind, model: model || undefined, sort, q: q || undefined, limit: EXPLORE_PAGE_SIZE }, viewer?.id);

  return (
    <>
      <PageHero
        eyebrow={t('eyebrow')}
        title={t('title')}
        lede={t('lede')}
        actions={
          <>
            <Button asChild variant="primary" size="lg"><Link href="/app/image" data-testid="explore-create">{t('createCta')}</Link></Button>
            <Button asChild variant="secondary" size="lg"><Link href="/presets">{t('browsePresets')}</Link></Button>
          </>
        }
      />
      <div className="container-page pb-16">
        <ExploreGallery initialFilters={{ kind, model, sort, q }} initialPage={initialPage} />
      </div>
    </>
  );
}
