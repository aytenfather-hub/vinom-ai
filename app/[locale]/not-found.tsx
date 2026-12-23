import { getLocale, getTranslations } from 'next-intl/server';
import { AudioLines, ChevronRight, Clapperboard, Coins, Image as ImageIcon, LifeBuoy, Mail } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { MarketingHeader } from '@/components/layout/marketing-header';
import { FooterCompact } from '@/components/layout/footer';
import { NotFoundArt } from '@/components/marketing/error-art';
import { HelpSearch, type HelpSearchItem } from '@/components/company/help-search';
import { helpArticles } from '@/lib/content/help';
import { hiddenPages, shownTools } from '@/lib/server/ready';
import { l10n } from '@/lib/utils';

const PLACES = [
  { key: 'video', href: '/tools/video', icon: Clapperboard },
  { key: 'image', href: '/tools/image', icon: ImageIcon },
  { key: 'audio', href: '/tools/audio', icon: AudioLines },
  { key: 'pricing', href: '/pricing', icon: Coins },
  { key: 'help', href: '/help', icon: LifeBuoy },
  { key: 'contact', href: '/contact', icon: Mail },
] as const;

/**
 * 404: a page that moved or never existed (old links from the site vinomai.com pointed at before mostly move for good
 * instead, config/legacy-paths.ts). It searches the whole site (tools, pages, help) and lists the usual places.
 */
export default async function NotFound() {
  const locale = await getLocale();
  const t = await getTranslations('errors');
  const tt = await getTranslations('tools');
  const other = locale === 'ar' ? 'en' : 'ar';
  const [tools, hid] = await Promise.all([shownTools(), hiddenPages()]);
  const items: HelpSearchItem[] = [
    ...PLACES.map((p) => ({ slug: p.key, href: p.href, title: t(`404.links.${p.key}.title`), excerpt: t(`404.links.${p.key}.body`), category: 'VINOM' })),
    ...tools.map((x) => ({ slug: `tool-${x.slug}`, href: x.href, title: l10n(x.name, locale), excerpt: l10n(x.description, locale), category: tt(`cat.${x.category}`), alt: `${l10n(x.name, other)} ${l10n(x.description, other)}` })),
    ...helpArticles.filter((a) => !hid.includes(`/help/${a.slug}`)).map((a) => ({ slug: `help-${a.slug}`, href: `/help/${a.slug}`, title: l10n(a.title, locale), excerpt: l10n(a.excerpt, locale), category: t('404.links.help.title'), alt: `${l10n(a.title, other)} ${l10n(a.excerpt, other)}` })),
  ];
  return (
    <>
      <MarketingHeader />
      <main className="container-page flex flex-col items-center gap-6 py-14 text-center md:py-20">
        <NotFoundArt />
        <h1 className="t-display-l">{t('404.title')}</h1>
        <p className="max-w-lg t-body-l text-text-muted">{t('404.body')}</p>
        <HelpSearch id="site" items={items} label={t('404.searchLabel')} placeholder={t('404.searchPlaceholder')} popular={[t('404.suggest.0'), t('404.suggest.1'), t('404.suggest.2')]} />

        <section className="mt-6 w-full max-w-4xl text-start" aria-labelledby="nf-places">
          <h2 id="nf-places" className="mb-1 t-display-m">{t('404.popularTitle')}</h2>
          <p className="mb-5 t-body text-text-muted">{t('404.oldLink')}</p>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {PLACES.map(({ key, href, icon: Icon }) => (
              <li key={key}>
                <Link href={href} className="group flex min-h-[72px] items-center gap-3 rounded-lg border border-line bg-surface-1 p-4 transition-colors hover:border-ember/50 hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ember" data-testid={`nf-${key}`}>
                  <span className="grid size-11 shrink-0 place-items-center rounded-md bg-ember-soft text-ember-ink"><Icon className="size-5" aria-hidden /></span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="t-label text-text">{t(`404.links.${key}.title`)}</span>
                    <span className="truncate t-caption text-text-muted" dir={key === 'contact' ? 'ltr' : undefined}>{t(`404.links.${key}.body`)}</span>
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-text-muted transition-transform group-hover:translate-x-0.5 rtl:-scale-x-100 rtl:group-hover:-translate-x-0.5" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <Button asChild variant="primary" size="lg"><Link href="/">{t('404.home')}</Link></Button>
          <Button asChild variant="secondary" size="lg"><Link href="/explore">{t('404.explore')}</Link></Button>
        </div>
      </main>
      <FooterCompact />
    </>
  );
}
