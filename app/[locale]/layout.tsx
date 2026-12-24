import { dataMode } from '@/lib/env';
import { TiltDelegate } from '@/components/motion/tilt-delegate';
import { chunkGuardScript } from '@/lib/chunk-guard';
import { SITE_ORIGIN } from '@/lib/seo/index-policy';
import type { Metadata, Viewport } from 'next';
import { notFound } from 'next/navigation';
import { hasLocale, NextIntlClientProvider } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { pickMessages } from '@/components/providers/scoped-messages';
import { routing, dirOf } from '@/i18n/routing';
import { fontVars } from '../fonts';
import { Providers } from '@/components/providers/providers';
import { ConsentMount } from '@/components/consent/consent-mount';
import { organizationJsonLd } from '@/config/company';
import { GOOGLE_SITE_VERIFICATION } from '@/config/site-verification';

const ORG_LD = JSON.stringify(organizationJsonLd()).replace(/</g, '\\u003c');
import '../globals.css';
import { SITE_MEDIA_ORIGIN } from '@/lib/site-media';

export const viewport: Viewport = {
  themeColor: [{ media: '(prefers-color-scheme: dark)', color: '#0B0A0F' }, { media: '(prefers-color-scheme: light)', color: '#F6F3EC' }],
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'common' });
  return {
    metadataBase: new URL(SITE_ORIGIN),
    title: { default: t('meta.title'), template: `%s · VINOM AI` },
    description: t('meta.description'),
    applicationName: 'VINOM AI',
    // favicon.ico first: Google's result icon reads it (a multiple of 48 px); then SVG and PNG for browsers and phones
    icons: {
      icon: [
        { url: '/favicon.ico', sizes: '48x48' },
        { url: '/icon.svg', type: 'image/svg+xml' },
        { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      ],
      apple: [{ url: '/apple-touch-icon.png', sizes: '180x180' }],
    },
    manifest: '/manifest.webmanifest',
    ...(GOOGLE_SITE_VERIFICATION ? { verification: { google: GOOGLE_SITE_VERIFICATION } } : {}),
    openGraph: { siteName: 'VINOM AI', type: 'website', locale: locale === 'ar' ? 'ar_AE' : 'en_US', alternateLocale: locale === 'ar' ? ['en_US'] : ['ar_AE'], images: [{ url: '/brand/vinom-og-1200x630.jpg', width: 1200, height: 630, alt: 'VINOM AI — Make it move.' }] },
    twitter: { card: 'summary_large_image', images: ['/brand/vinom-og-1200x630.jpg'] },
  };
}

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

// weak device or data saver → html[data-lite]: lighter glass blur and no scroll blur on the hero wall (CSS only)
const LITE_SCRIPT = `(function(){try{var n=navigator,c=n.connection||{};if(c.saveData||(n.deviceMemory&&n.deviceMemory<4)||(n.hardwareConcurrency&&n.hardwareConcurrency<4))document.documentElement.dataset.lite='true'}catch(e){}})();`;
/**
 * Visitor preferences, applied before the first paint from their cookies, so the HTML itself is the same for
 * everyone (public pages can be cached by the CDN): theme (dark/light/system), reduced motion, and whether the
 * cookie choice was already made (the banner is in the HTML and hides at once when it was), and the language of the
 * page as the remembered language (a bare "/" opens in it; the cached page itself sends no Set-Cookie).
 */
const PREFS_SCRIPT = `(function(){try{var d=document.documentElement,c=document.cookie;var m=c.match(/(?:^|; )vinom_theme=(dark|light|system)/);var p=m?m[1]:'dark';d.dataset.themePref=p;d.dataset.theme=p==='system'?(matchMedia('(prefers-color-scheme: light)').matches?'light':'dark'):p;if(/(?:^|; )vinom_rm=1/.test(c))d.dataset.reduceMotion='true';var k=c.match(/(?:^|; )vinom_consent=v[12]\\.[01]{1,2}\\.(\\d{9,11})/);if(k&&Date.now()/1000-Number(k[1])<15724800)d.dataset.consent='1';var F=function(){d.dataset.fonts='1'};setTimeout(F,2500);document.addEventListener('DOMContentLoaded',function(){requestAnimationFrame(function(){document.fonts&&document.fonts.ready?document.fonts.ready.then(F):F()})});var L=d.lang;if(c.indexOf('VINOM_LOCALE='+L)<0)document.cookie='VINOM_LOCALE='+L+';path=/;max-age=31536000;samesite=lax'}catch(e){}})();`;

export default async function LocaleLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const messages = await pickMessages('base');
  const demoMode = dataMode() === 'demo';
  return (
    <html lang={locale} dir={dirOf(locale)} data-theme="dark" data-theme-pref="dark" className={fontVars} suppressHydrationWarning>
      <head>
        {/* first: a file that fails to load reloads the page once, then shows a message (never a blank page) */}
        <script dangerouslySetInnerHTML={{ __html: chunkGuardScript(locale) }} />
        <script dangerouslySetInnerHTML={{ __html: PREFS_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: LITE_SCRIPT }} />
        {/* every page shows media from the storage host: open that connection while the HTML is still arriving */}
        {process.env.NEXT_PUBLIC_SUPABASE_URL ? <link rel="preconnect" href={process.env.NEXT_PUBLIC_SUPABASE_URL} /> : null}
        {SITE_MEDIA_ORIGIN && SITE_MEDIA_ORIGIN !== process.env.NEXT_PUBLIC_SUPABASE_URL ? <link rel="preconnect" href={SITE_MEDIA_ORIGIN} /> : null}
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ORG_LD }} />
      </head>
      <body>
        <NextIntlClientProvider messages={messages} locale={locale}>
          <Providers locale={locale} demoMode={demoMode}>
            {children}
            <ConsentMount />
            <TiltDelegate />
          </Providers>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
