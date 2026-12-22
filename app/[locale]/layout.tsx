import { dataMode } from '@/lib/env';
import { SITE_ORIGIN } from '@/lib/seo/index-policy';
import type { Metadata, Viewport } from 'next';
import { notFound } from 'next/navigation';
import { cookies } from 'next/headers';
import { hasLocale, NextIntlClientProvider } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { pickMessages } from '@/components/providers/scoped-messages';
import { routing, dirOf } from '@/i18n/routing';
import { fontVars } from '../fonts';
import { Providers } from '@/components/providers/providers';
import '../globals.css';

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
    icons: { icon: [{ url: '/favicon.ico', sizes: '48x48' }, { url: '/icon.svg', type: 'image/svg+xml' }, { url: '/icon-192.png', sizes: '192x192', type: 'image/png' }], apple: [{ url: '/apple-touch-icon.png', sizes: '180x180' }] },
    manifest: '/manifest.webmanifest',
    openGraph: { siteName: 'VINOM AI', images: ['/brand/vinom-mark-dark-1024.png'] },
  };
}

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

// weak device or data saver → html[data-lite]: lighter glass blur and no scroll blur on the hero wall (CSS only)
const LITE_SCRIPT = `(function(){try{var n=navigator,c=n.connection||{};if(c.saveData||(n.deviceMemory&&n.deviceMemory<4)||(n.hardwareConcurrency&&n.hardwareConcurrency<4))document.documentElement.dataset.lite='true'}catch(e){}})();`;
const THEME_SCRIPT = `(function(){try{var d=document.documentElement;var t=d.dataset.themePref;if(t==='system'){d.dataset.theme=matchMedia('(prefers-color-scheme: light)').matches?'light':'dark'}}catch(e){}})();`;

export default async function LocaleLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const messages = await pickMessages('base');
  const jar = await cookies();
  const themePref = jar.get('vinom_theme')?.value ?? 'dark';
  const theme = themePref === 'light' ? 'light' : 'dark';
  const reduceMotion = jar.get('vinom_rm')?.value === '1';
  const demoMode = dataMode() === 'demo';
  return (
    <html lang={locale} dir={dirOf(locale)} data-theme={theme} data-theme-pref={themePref} data-reduce-motion={reduceMotion ? 'true' : undefined} className={fontVars} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: LITE_SCRIPT }} />
        {/* every page shows media from the storage host: open that connection while the HTML is still arriving */}
        {process.env.NEXT_PUBLIC_SUPABASE_URL ? <link rel="preconnect" href={process.env.NEXT_PUBLIC_SUPABASE_URL} /> : null}
        {themePref === 'system' ? <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} /> : null}
      </head>
      <body>
        <NextIntlClientProvider messages={messages} locale={locale}>
          <Providers locale={locale} reduceMotion={reduceMotion} demoMode={demoMode}>
            {children}
          </Providers>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
