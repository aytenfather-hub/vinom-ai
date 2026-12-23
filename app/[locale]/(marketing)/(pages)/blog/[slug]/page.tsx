import { alternatesFor } from '@/i18n/routing';
import { TRIAL_CREDITS } from '@/config/plans';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { routing } from '@/i18n/routing';
import { blogPosts, getPost, readingMinutes, relatedPosts } from '@/lib/content/blog';
import { BlogBody } from '@/components/content/blog-body';
import { BlogCard } from '@/components/content/blog-card';
import { Reveal } from '@/components/content/reveal';
import { GenArt } from '@/components/media/gen-art';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { fmtDate } from '@/lib/utils';
import type { Locale } from '@/lib/types';

type Props = { params: Promise<{ locale: string; slug: string }> };

export function generateStaticParams() {
  return routing.locales.flatMap((locale) => blogPosts.map((p) => ({ locale, slug: p.slug })));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  const post = getPost(slug);
  const t = await getTranslations({ locale, namespace: 'content' });
  if (!post) return { title: t('blog.notFound') };
  const loc = locale === 'ar' ? 'ar' : 'en';
  return {
    title: post.title[loc],
    description: post.excerpt[loc],
    openGraph: { type: 'article', publishedTime: post.date, title: post.title[loc], description: post.excerpt[loc], siteName: 'VINOM AI', locale: loc === 'ar' ? 'ar_AE' : 'en_US', images: [{ url: '/brand/vinom-og-1200x630.jpg', width: 1200, height: 630, alt: post.title[loc] }] },
    alternates: alternatesFor(locale, `/blog/${slug}`),
  };
}

export default async function BlogPostPage({ params }: Props) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const post = getPost(slug);
  if (!post) notFound();
  const t = await getTranslations('content');
  const loc = (locale === 'ar' ? 'ar' : 'en') as Locale;
  const related = relatedPosts(post, 3);

  return (
    <article className="pb-20">
      <header className="container-page pt-6 md:pt-10">
        <Link href="/blog" className="mb-6 inline-flex min-h-10 items-center gap-2 rounded-md t-label text-text-muted hover:text-text">
          <ArrowLeft className="size-4 rtl:-scale-x-100" />{t('blog.back')}
        </Link>
        <Reveal className="mx-auto max-w-3xl">
          <p className="mb-4 flex flex-wrap items-center gap-x-2 gap-y-1 t-caption text-text-muted">
            <span className="text-text">{t(`blog.categories.${post.category}`)}</span>
            <span aria-hidden>·</span>
            <time dateTime={post.date}>{fmtDate(post.date, loc, { dateStyle: 'long' })}</time>
            <span aria-hidden>·</span>
            <span>{t('blog.minutes', { n: readingMinutes(post, loc) })}</span>
          </p>
          <h1 className="t-display-l text-balance break-words">{post.title[loc]}</h1>
          <p className="mt-4 t-body-l text-text-muted text-pretty">{post.excerpt[loc]}</p>
          <div className="mt-6 flex items-center gap-3">
            <Avatar seed={post.author.seed} name={post.author.name[loc]} size={40} />
            <div className="min-w-0">
              <p className="t-label text-text">{post.author.name[loc]}</p>
              <p className="t-caption text-text-muted">{post.author.role[loc]}</p>
            </div>
          </div>
        </Reveal>
        <Reveal delay={0.08} className="mx-auto mt-10 max-w-5xl">
          <GenArt seed={post.seed} className="aspect-[21/9] w-full rounded-lg" label={t('blog.coverAlt', { title: post.title[loc] })} />
        </Reveal>
      </header>

      <div className="container-page">
        <div className="mx-auto mt-10 max-w-[68ch]">
          <BlogBody blocks={post.blocks} locale={loc} labels={{ tip: t('blog.tip'), prompt: t('blog.prompt'), copyPrompt: t('blog.copyPrompt'), copied: t('blog.promptCopied') }} />
          <aside className="mt-12 flex flex-col items-start gap-4 rounded-lg border border-line bg-surface-1 p-6 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-[18px] font-semibold text-text">{t('blog.ctaTitle')}</p>
              <p className="t-body text-text-muted">{t('blog.ctaBody', { n: TRIAL_CREDITS })}</p>
            </div>
            <Button asChild variant="primary" size="lg"><Link href="/signup" data-testid="blog-cta">{t('blog.ctaButton')}</Link></Button>
          </aside>
        </div>

        {related.length ? (
          <section aria-labelledby="related-posts" className="mt-20 border-t border-line pt-12">
            <h2 id="related-posts" className="mb-8 t-display-m">{t('blog.related')}</h2>
            <div className="grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
              {related.map((p) => (
                <BlogCard key={p.slug} post={p} locale={loc} categoryLabel={t(`blog.categories.${p.category}`)} minutesLabel={t('blog.minutes', { n: readingMinutes(p, loc) })} />
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </article>
  );
}
