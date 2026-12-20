import { getLocale, getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { LEGAL_PATHS } from '@/config/company';
import { cn } from '@/lib/utils';
import { CompanyLine } from './company-line';
import { CookieSettingsLink } from '@/components/consent/cookie-settings-link';

/** Compact legal footer for pages without the full marketing footer (auth, settings). */
export async function LegalStrip({ className, align = 'center' }: { className?: string; align?: 'center' | 'start' }) {
  const t = await getTranslations('nav.footer');
  const locale = await getLocale();
  const links: [string, string][] = [
    [LEGAL_PATHS.terms, t('terms')], [LEGAL_PATHS.acceptableUse, t('acceptableUse')], [LEGAL_PATHS.privacy, t('privacy')],
    [LEGAL_PATHS.cookies, t('cookies')], [LEGAL_PATHS.refunds, t('refunds')], ['/about', t('about')], ['/contact', t('contact')],
  ];
  return (
    <footer data-testid="legal-strip" className={cn('flex flex-col gap-2 t-caption text-text-muted', align === 'center' ? 'items-center text-center' : 'items-start', className)}>
      <nav aria-label={t('legal')} className={cn('flex flex-wrap gap-x-4 gap-y-1', align === 'center' && 'justify-center')}>
        {links.map(([href, label]) => <Link key={href} href={href} className="hover:text-text">{label}</Link>)}
        <CookieSettingsLink label={t('cookieSettings')} />
      </nav>
      <span>© 2026 VINOM AI</span>
      <CompanyLine locale={locale} className="max-w-3xl" />
    </footer>
  );
}
