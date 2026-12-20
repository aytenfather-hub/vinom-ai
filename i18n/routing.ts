import { defineRouting } from 'next-intl/routing';

export const locales = ['en', 'ar'] as const;
export type Locale = (typeof locales)[number];

export const routing = defineRouting({
  locales,
  defaultLocale: 'en',
  // Every page has its language in the URL: /en/pricing and /ar/pricing. A bare path ("/", "/pricing") goes to the
  // saved language (cookie), else the browser's. Before, English had no prefix, so the Arabic cookie took it over.
  localePrefix: 'always',
  localeCookie: { name: 'VINOM_LOCALE', maxAge: 60 * 60 * 24 * 365 },
  // hreflang comes from proxy.ts (always vinomai.com); the library's own links would name whatever host served the page
  alternateLinks: false,
});

export const rtlLocales: Locale[] = ['ar'];
export const dirOf = (l: string) => (rtlLocales.includes(l as Locale) ? 'rtl' : 'ltr');

/** URL prefix of a language: '/en' or '/ar' (anything else counts as English). */
export const pathPrefix = (locale?: string | null) => (locale === 'ar' ? '/ar' : '/en');

/** canonical + hreflang for a page, given its path without the prefix ('/' for the home page). */
export function alternatesFor(locale: string | undefined, path: string) {
  const p = path === '/' ? '' : path;
  return { canonical: `${pathPrefix(locale)}${p}`, languages: { en: `/en${p}`, ar: `/ar${p}`, 'x-default': `/en${p}` } };
}
