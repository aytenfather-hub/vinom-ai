'use client';
/**
 * Cookie consent, kept in one strictly-necessary cookie `vinom_consent` for 6 months:
 *   v2.<analytics 0|1><advertising 0|1>.<unix seconds when chosen>   (v1.<analytics>.<seconds> still read: no ads)
 * No optional category is on until the visitor turns it on. Analytics (GA4) checks hasConsent('analytics');
 * advertising (Google Ads, Meta) checks hasConsent('advertising') (components/consent/ad-tracking.tsx).
 */
export const CONSENT_COOKIE = 'vinom_consent';
export const CONSENT_MAX_AGE = 60 * 60 * 24 * 182; // 6 months
export const OPEN_EVENT = 'vinom:cookie-settings';

export interface Consent { analytics: boolean; advertising: boolean; at: number }
export interface ConsentChoice { analytics: boolean; advertising?: boolean }

export function parseConsent(raw: string | undefined | null): Consent | null {
  const m = /^v1\.([01])\.(\d{9,11})$/.exec(raw ?? '') ?? /^v2\.([01])([01])\.(\d{9,11})$/.exec(raw ?? '');
  if (!m) return null;
  const v2 = m.length === 4;
  const at = Number(v2 ? m[3] : m[2]);
  if (Date.now() / 1000 - at > CONSENT_MAX_AGE) return null; // older than 6 months: ask again
  return { analytics: m[1] === '1', advertising: v2 && m[2] === '1', at };
}

export function serializeConsent(c: ConsentChoice, now = Date.now()): string {
  return `v2.${c.analytics ? 1 : 0}${c.advertising ? 1 : 0}.${Math.floor(now / 1000)}`;
}

export function readConsent(): Consent | null {
  if (typeof document === 'undefined') return null;
  const hit = document.cookie.split('; ').find((p) => p.startsWith(`${CONSENT_COOKIE}=`));
  return parseConsent(hit ? decodeURIComponent(hit.slice(CONSENT_COOKIE.length + 1)) : null);
}

export function saveConsent(c: ConsentChoice) {
  const secure = location.protocol === 'https:' ? '; secure' : '';
  document.cookie = `${CONSENT_COOKIE}=${serializeConsent(c)}; path=/; max-age=${CONSENT_MAX_AGE}; samesite=lax${secure}`;
  window.dispatchEvent(new CustomEvent('vinom:consent', { detail: c }));
}

export function hasConsent(category: 'analytics' | 'advertising'): boolean {
  return readConsent()?.[category] === true;
}

export function openCookieSettings() {
  window.dispatchEvent(new Event(OPEN_EVENT));
}
