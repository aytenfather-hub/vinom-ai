import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { L10n } from './types';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Pick the right language from a bilingual catalog field. */
export const l10n = (v: L10n | string | undefined, locale: string) => (typeof v === 'string' ? v : v ? (locale === 'ar' ? v.ar : v.en) : '');

export const fmtNumber = (n: number, locale: string) => new Intl.NumberFormat(locale === 'ar' ? 'ar-SA-u-nu-latn' : 'en-US').format(n);
// Prices read "$23" in both languages: the Arabic currency pattern ("23 US$") shows as "$US 23" inside RTL text.
export const fmtMoney = (usd: number, _locale: string, currency = 'USD') =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency, maximumFractionDigits: usd % 1 ? 2 : 0 }).format(usd);
export const fmtDate = (iso: string, locale: string, opts: Intl.DateTimeFormatOptions = { dateStyle: 'medium' }) =>
  new Intl.DateTimeFormat(locale === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-US', opts).format(new Date(iso));
export function fmtRelative(iso: string, locale: string) {
  const diff = (Date.parse(iso) - Date.now()) / 1000;
  const rtf = new Intl.RelativeTimeFormat(locale === 'ar' ? 'ar-u-nu-latn' : 'en', { numeric: 'auto' });
  const abs = Math.abs(diff);
  if (abs < 60) return rtf.format(Math.round(diff), 'second');
  if (abs < 3600) return rtf.format(Math.round(diff / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), 'hour');
  if (abs < 86400 * 30) return rtf.format(Math.round(diff / 86400), 'day');
  return fmtDate(iso, locale);
}
export const fmtBytes = (b: number) => (b > 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`);
export const fmtDuration = (s: number) => (s >= 60 ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}` : `${Math.round(s)}s`);

export function hashStr(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** The free plan (and admin-set plans) are stored as ending ~100 years ahead: show "no end date", not a year like 2126. */
export const isOpenEnded = (iso?: string | null) => !!iso && Date.parse(iso) - Date.now() > 5 * 365 * 864e5;
