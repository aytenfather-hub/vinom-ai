import { alternatesFor } from '@/i18n/routing';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { blogPosts, readingMinutes } from '@/lib/content/blog';
import { BlogCard } from '@/components/content/blog-card';
import { PageHero } from '@/components/content/page-hero';
import { Reveal } from '@/components/content/reveal';
import type { Locale } from '@/lib/types';

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'content' });
  return { title: t('blog.meta.title'), description: t('blog.meta.description'), alternates: alternatesFor(locale, '/blog') };
}

export default async function BlogIndex({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('content');
  const loc = (locale === 'ar' ? 'ar' : 'en') as Locale;
  const posts = [...blogPosts].sort((a, b) => b.date.localeCompare(a.date));
  const [featured, ...rest] = posts;
  const card = (p: (typeof posts)[number], featuredCard = false) => (
    <BlogCard post={p} locale={loc} featured={featuredCard} categoryLabel={t(`blog.categories.${p.category}`)} minutesLabel={t('blog.minutes', { n: readingMinutes(p, loc) })} />
  );
  return (
    <>
      <PageHero eyebrow={t('blog.eyebrow')} title={t('blog.title')} lede={t('blog.lede')} />
      <div className="container-page pb-20">
        <Reveal className="border-b border-line pb-12">{card(featured, true)}</Reveal>
        <div className="grid gap-x-6 gap-y-12 pt-12 sm:grid-cols-2 lg:grid-cols-3">
          {rest.map((p, i) => <Reveal key={p.slug} delay={(i % 3) * 0.06}>{card(p)}</Reveal>)}
        </div>
      </div>
    </>
  );
}
