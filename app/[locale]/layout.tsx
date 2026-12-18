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
    metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'),
    title: { default: t('meta.title'), template: `%s · VINOM AI` },
    description: t('meta.description'),
    applicationName: 'VINOM AI',
    icons: { icon: '/icon.svg', apple: '/brand/vinom-mark-1024.png' },
    alternates: { languages: { en: '/', ar: '/ar' } },
    openGraph: { siteName: 'VINOM AI', images: ['/brand/vinom-mark-dark-1024.png'] },
  };
}

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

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
  const demoMode = process.env.NODE_ENV !== 'production' || process.env.NEXT_PUBLIC_DEMO_MODE === 'true';
  return (
    <html lang={locale} dir={dirOf(locale)} data-theme={theme} data-theme-pref={themePref} data-reduce-motion={reduceMotion ? 'true' : undefined} className={fontVars} suppressHydrationWarning>
      <head>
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
