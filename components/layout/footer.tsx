import { getLocale, getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { Wordmark } from '@/components/brand/logo';
import { footerNav } from '@/config/nav';
import { InstagramIcon, TiktokIcon, XIcon, YoutubeIcon } from '@/components/ui/icon';
import { FooterLocale } from './footer-locale';
import { CompanyLine } from '@/components/company/company-line';
import { CookieSettingsLink } from '@/components/consent/cookie-settings-link';

export async function Footer() {
  const t = await getTranslations('nav');
  const tc = await getTranslations('common');
  const locale = await getLocale();
  const cols = Object.entries(footerNav) as [keyof typeof footerNav, (typeof footerNav)[keyof typeof footerNav]][];
  return (
    <footer className="mt-20 border-t border-line bg-ink">
      <div className="container-page grid gap-10 py-14 md:grid-cols-[1.4fr_repeat(4,1fr)]">
        <div className="flex flex-col gap-4">
          <Wordmark locale={locale} height={28} />
          <p className="max-w-xs t-body text-text-muted">{tc('tagline')}</p>
          <div className="flex gap-2">
            {[XIcon, InstagramIcon, TiktokIcon, YoutubeIcon].map((I, i) => (
              <a key={i} href="#" aria-label={['X', 'Instagram', 'TikTok', 'YouTube'][i]} className="grid size-9 place-items-center rounded-md bg-surface-2 text-text-muted hover:text-text"><I className="size-4" /></a>
            ))}
          </div>
          <FooterLocale />
        </div>
        {cols.map(([col, items]) => (
          <div key={col}>
            <div className="mb-3 t-label text-text">{t(`footer.${col}`)}</div>
            <ul className="flex flex-col gap-2">
              {items.map((it) => <li key={it.key}><Link href={it.href} className="t-body text-text-muted hover:text-text">{t(`footer.${it.key}`)}</Link></li>)}
              {col === 'legal' ? <li><CookieSettingsLink label={t('footer.cookieSettings')} className="t-body text-text-muted" /></li> : null}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-line">
        <div className="container-page flex flex-col gap-1.5 py-5 t-caption text-text-muted">
          <span>© 2026 VINOM AI · {tc('rights')}</span>
          <CompanyLine locale={locale} className="max-w-4xl" />
        </div>
      </div>
    </footer>
  );
}
