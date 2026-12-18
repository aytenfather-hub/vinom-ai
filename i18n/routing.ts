import { defineRouting } from 'next-intl/routing';

export const locales = ['en', 'ar'] as const;
export type Locale = (typeof locales)[number];

export const routing = defineRouting({
  locales,
  defaultLocale: 'en',
  // English lives at /pricing, Arabic at /ar/pricing
  localePrefix: 'as-needed',
  localeCookie: { name: 'VINOM_LOCALE', maxAge: 60 * 60 * 24 * 365 },
});

export const rtlLocales: Locale[] = ['ar'];
export const dirOf = (l: string) => (rtlLocales.includes(l as Locale) ? 'rtl' : 'ltr');
