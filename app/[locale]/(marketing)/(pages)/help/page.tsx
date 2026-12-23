import { alternatesFor } from '@/i18n/routing';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ChevronRight, Coins, CreditCard, Rocket, ShieldCheck, Sparkles, UserCog, MessageCircle } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { HelpSearch } from '@/components/company/help-search';
import { SupportAsk } from '@/components/company/support-ask';
import { isRealData } from '@/lib/env';
import { helpArticles, helpCategories, type HelpCategory } from '@/lib/content/help';
import { l10n } from '@/lib/utils';
import { hiddenPages } from '@/lib/server/ready';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'help' });
  return { title: t('meta.title'), description: t('meta.description'), alternates: alternatesFor(locale, '/help') };
}

const CATEGORY_ICON: Record<HelpCategory, React.ComponentType<{ className?: string }>> = {
  'getting-started': Rocket, credits: Coins, billing: CreditCard, studios: Sparkles, safety: ShieldCheck, account: UserCog,
};

export default async function HelpPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('help');
  const other = locale === 'ar' ? 'en' : 'ar';
  // articles about things that are not live yet stay hidden (config/availability READY_PAGES)
  const hid = await hiddenPages();
  const articles = helpArticles.filter((a) => !hid.includes(`/help/${a.slug}`));
  const items = articles.map((a) => ({ slug: a.slug, title: l10n(a.title, locale), excerpt: l10n(a.excerpt, locale), category: t(`categories.${a.category}.name`), alt: `${l10n(a.title, other)} ${l10n(a.excerpt, other)}` }));
  const popular = articles.filter((a) => a.popular);
  return (
    <>
      <section className="container-page flex flex-col items-center gap-5 pb-12 pt-14 text-center md:pt-20">
        <span className="t-label text-text-muted">{t('eyebrow')}</span>
        <h1 className="t-display-xl">{t('title')}</h1>
        <p className="max-w-xl t-body-l text-text-muted">{t('body')}</p>
        <HelpSearch items={items} popular={[t('suggest.0'), t('suggest.1'), t('suggest.2')]} />
      </section>

      {isRealData() ? <SupportAsk /> : null}

      <section className="container-page py-8" aria-labelledby="help-cats">
        <h2 id="help-cats" className="mb-5 t-display-m">{t('categoriesTitle')}</h2>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {helpCategories.map((c) => {
            const Icon = CATEGORY_ICON[c];
            const n = articles.filter((a) => a.category === c).length;
            return (
              <li key={c}>
                <a href={`#cat-${c}`} className="flex h-full gap-4 rounded-lg border border-line bg-surface-1 p-5 transition-colors hover:bg-surface-2" data-testid={`help-cat-${c}`}>
                  <span className="grid size-10 shrink-0 place-items-center rounded-md bg-surface-2"><Icon className="size-5 text-text" aria-hidden /></span>
                  <span className="flex flex-col gap-1">
                    <span className="text-[17px] font-semibold text-text">{t(`categories.${c}.name`)}</span>
                    <span className="t-body text-text-muted">{t(`categories.${c}.body`)}</span>
                    <span className="t-caption text-text-muted">{t('articleCount', { n })}</span>
                  </span>
                </a>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="container-page py-8" aria-labelledby="help-popular">
        <h2 id="help-popular" className="mb-5 t-display-m">{t('popularTitle')}</h2>
        <ol className="grid gap-x-8 md:grid-cols-2">
          {popular.map((a, i) => (
            <li key={a.slug}>
              <Link href={`/help/${a.slug}`} className="group flex items-start gap-4 border-b border-line py-4">
                <span className="font-mono text-[13px] leading-6 text-text-muted">{String(i + 1).padStart(2, '0')}</span>
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="t-label text-text group-hover:underline group-hover:underline-offset-4">{l10n(a.title, locale)}</span>
                  <span className="t-body text-text-muted">{l10n(a.excerpt, locale)}</span>
                </span>
                <ChevronRight className="mt-1 size-4 shrink-0 text-text-muted rtl:-scale-x-100" aria-hidden />
              </Link>
            </li>
          ))}
        </ol>
      </section>

      <section className="container-page py-8" aria-labelledby="help-all">
        <h2 id="help-all" className="mb-5 t-display-m">{t('allTitle')}</h2>
        <div className="grid gap-x-8 gap-y-10 md:grid-cols-2 lg:grid-cols-3">
          {helpCategories.map((c) => (
            <div key={c} id={`cat-${c}`} className="scroll-mt-24">
              <h3 className="mb-2 t-label text-text-muted">{t(`categories.${c}.name`)}</h3>
              <ul className="flex flex-col">
                {articles.filter((a) => a.category === c).map((a) => (
                  <li key={a.slug}>
                    <Link href={`/help/${a.slug}`} className="flex min-h-11 items-center gap-2 border-b border-line py-2 t-body text-text hover:text-ember-ink">
                      <span className="flex-1">{l10n(a.title, locale)}</span>
                      <ChevronRight className="size-4 shrink-0 text-text-muted rtl:-scale-x-100" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <section className="container-page py-10">
        <div className="flex flex-col items-start gap-4 rounded-lg border border-line bg-surface-1 p-6 md:flex-row md:items-center md:justify-between md:p-8">
          <div className="flex gap-4">
            <MessageCircle className="mt-1 size-6 shrink-0 text-text-muted" aria-hidden />
            <div>
              <h2 className="text-[19px] font-semibold text-text">{t('stillNeed.title')}</h2>
              <p className="t-body text-text-muted">{t('stillNeed.body')}</p>
            </div>
          </div>
          <Button asChild variant="secondary" size="lg"><Link href="/contact">{t('stillNeed.cta')}</Link></Button>
        </div>
      </section>
    </>
  );
}
