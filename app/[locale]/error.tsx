'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { RotateCcw } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { Wordmark } from '@/components/brand/logo';
import { Button } from '@/components/ui/button';
import { NotFoundArt } from '@/components/marketing/error-art';
import { CompanyLine } from '@/components/company/company-line';
import { CookieSettingsLink } from '@/components/consent/cookie-settings-link';
import { LEGAL_PATHS } from '@/config/company';

/** Designed 500 for any segment under [locale]. The locale layout (providers, fonts) stays mounted. */
export default function LocaleError({ error, retry, reset }: { error: unknown; retry?: () => void; reset?: () => void }) {
  const t = useTranslations('errors');
  const tf = useTranslations('nav.footer');
  const locale = useLocale();
  const digest = error instanceof Error ? (error as Error & { digest?: string }).digest : undefined;
  React.useEffect(() => { console.error(error); }, [error]);
  const again = () => (retry ?? reset)?.();
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="container-page flex h-16 items-center">
        <Link href="/" aria-label="VINOM AI"><Wordmark locale={locale} height={24} /></Link>
      </header>
      <main id="main" className="container-page flex flex-1 flex-col items-center justify-center gap-6 py-16 text-center" data-testid="error-500">
        <NotFoundArt code="500" />
        <h1 className="t-display-l">{t('500.title')}</h1>
        <p className="max-w-md t-body-l text-text-muted">{t('500.body')}</p>
        <div className="flex flex-wrap justify-center gap-2">
          <Button variant="primary" size="lg" onClick={again} data-testid="error-retry"><RotateCcw />{t('500.retry')}</Button>
          <Button asChild variant="secondary" size="lg"><Link href="/">{t('500.home')}</Link></Button>
          <Button asChild variant="ghost" size="lg"><Link href="/contact">{t('500.contact')}</Link></Button>
        </div>
        {digest ? <p className="t-caption text-text-muted">{t('500.ref')} <span className="font-mono" dir="ltr">{digest}</span></p> : null}
      </main>
      <footer className="container-page flex flex-col items-center gap-2 pb-6 text-center t-caption text-text-muted" data-testid="legal-strip">
        <nav aria-label={tf('legal')} className="flex flex-wrap justify-center gap-x-4 gap-y-1">
          <Link href={LEGAL_PATHS.terms} className="hover:text-text">{tf('terms')}</Link>
          <Link href={LEGAL_PATHS.acceptableUse} className="hover:text-text">{tf('acceptableUse')}</Link>
          <Link href={LEGAL_PATHS.privacy} className="hover:text-text">{tf('privacy')}</Link>
          <Link href={LEGAL_PATHS.cookies} className="hover:text-text">{tf('cookies')}</Link>
          <Link href={LEGAL_PATHS.refunds} className="hover:text-text">{tf('refunds')}</Link>
          <Link href="/about" className="hover:text-text">{tf('about')}</Link>
          <CookieSettingsLink label={tf('cookieSettings')} />
        </nav>
        <span>© 2026 VINOM AI</span>
        <CompanyLine locale={locale} className="max-w-3xl" />
      </footer>
    </div>
  );
}
