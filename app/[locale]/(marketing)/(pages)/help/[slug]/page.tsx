import { alternatesFor } from '@/i18n/routing';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ChevronRight, Clock, Info } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { HelpfulVote } from '@/components/company/helpful-vote';
import { getHelpArticle, helpArticles } from '@/lib/content/help';
import { fmtDate, l10n } from '@/lib/utils';
import { hiddenPages } from '@/lib/server/ready';

export function generateStaticParams() {
  return helpArticles.map((a) => ({ slug: a.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string; slug: string }> }): Promise<Metadata> {
  const { locale, slug } = await params;
  const a = getHelpArticle(slug);
  const t = await getTranslations({ locale, namespace: 'help' });
  if (!a) return { title: t('meta.title') };
  return { title: `${l10n(a.title, locale)} · ${t('meta.title')}`, description: l10n(a.excerpt, locale), alternates: alternatesFor(locale, `/help/${a.slug}`) };
}

export default async function HelpArticlePage({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const a = getHelpArticle(slug);
  if (!a || (await hiddenPages()).includes(`/help/${slug}`)) notFound();
  const t = await getTranslations('help');
  const hid = await hiddenPages();
  const related = a.related.map(getHelpArticle).filter((x): x is NonNullable<typeof x> => !!x && !hid.includes(`/help/${x.slug}`));
  return (
    <div className="container-page pb-10 pt-10 md:pt-14">
      <nav aria-label={t('article.breadcrumb')} className="mb-6">
        <ol className="flex flex-wrap items-center gap-1.5 t-caption text-text-muted">
          <li><Link href="/help" className="hover:text-text">{t('eyebrow')}</Link></li>
          <li aria-hidden><ChevronRight className="size-3.5 rtl:-scale-x-100" /></li>
          <li><Link href={{ pathname: '/help', hash: `cat-${a.category}` }} className="hover:text-text">{t(`categories.${a.category}.name`)}</Link></li>
        </ol>
      </nav>
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_300px]">
        <article className="min-w-0 max-w-3xl">
          <header className="mb-8 flex flex-col gap-3">
            <h1 className="t-display-l">{l10n(a.title, locale)}</h1>
            <p className="t-body-l text-text-muted">{l10n(a.excerpt, locale)}</p>
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 t-caption text-text-muted">
              <span>{t('article.updated', { date: fmtDate(a.updated, locale, { dateStyle: 'long' }) })}</span>
              <span aria-hidden>·</span>
              <span className="inline-flex items-center gap-1"><Clock className="size-3.5" aria-hidden />{t('article.minutes', { n: a.minutes })}</span>
            </p>
          </header>
          <div className="flex flex-col gap-4">
            {a.body.map((b, i) => {
              if (b.type === 'h') return <h2 key={i} className="mt-4 text-[20px] font-semibold text-text">{l10n(b.text, locale)}</h2>;
              if (b.type === 'p') return <p key={i} className="t-body-l text-text-muted">{l10n(b.text, locale)}</p>;
              if (b.type === 'note') return (
                <div key={i} role="note" className="flex gap-3 rounded-md border border-line bg-surface-2 p-4">
                  <Info className="mt-0.5 size-4 shrink-0 text-ultra" aria-hidden />
                  <p className="t-body text-text">{l10n(b.text, locale)}</p>
                </div>
              );
              if (b.type === 'steps') return (
                <ol key={i} className="flex flex-col gap-3">
                  {b.items.map((it, k) => (
                    <li key={k} className="flex gap-3">
                      <span className="grid size-7 shrink-0 place-items-center rounded-full bg-surface-2 font-mono text-[12px] text-text">{k + 1}</span>
                      <span className="pt-0.5 t-body-l text-text-muted">{l10n(it, locale)}</span>
                    </li>
                  ))}
                </ol>
              );
              return (
                <ul key={i} className="flex flex-col gap-2 ps-5">
                  {b.items.map((it, k) => <li key={k} className="list-disc t-body-l text-text-muted">{l10n(it, locale)}</li>)}
                </ul>
              );
            })}
          </div>
          <div className="mt-10"><HelpfulVote slug={a.slug} /></div>
        </article>

        <aside className="flex flex-col gap-6 lg:sticky lg:top-24 lg:self-start">
          <nav aria-labelledby="related-h">
            <h2 id="related-h" className="mb-2 t-label text-text">{t('article.related')}</h2>
            <ul className="flex flex-col">
              {related.map((r) => (
                <li key={r.slug}>
                  <Link href={`/help/${r.slug}`} className="flex min-h-11 items-center gap-2 border-b border-line py-2 t-body text-text-muted hover:text-text">
                    <span className="flex-1">{l10n(r.title, locale)}</span>
                    <ChevronRight className="size-4 shrink-0 rtl:-scale-x-100" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <div className="rounded-lg border border-line bg-surface-1 p-5">
            <h2 className="t-label text-text">{t('stillNeed.title')}</h2>
            <p className="mt-1 t-body text-text-muted">{t('stillNeed.body')}</p>
            <Button asChild variant="secondary" className="mt-3 w-full"><Link href="/contact">{t('stillNeed.cta')}</Link></Button>
          </div>
        </aside>
      </div>
    </div>
  );
}
