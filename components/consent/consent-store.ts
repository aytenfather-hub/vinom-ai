'use client';
/**
 * Cookie consent, kept in one strictly-necessary cookie `vinom_consent` for 6 months:
 *   v1.<analytics 0|1>.<unix seconds when chosen>
 * No optional category is on until the visitor turns it on. VINOM has no analytics or advertising
 * scripts today; anything optional added later must check hasConsent('analytics') before it runs.
 */
export const CONSENT_COOKIE = 'vinom_consent';
export const CONSENT_MAX_AGE = 60 * 60 * 24 * 182; // 6 months
export const OPEN_EVENT = 'vinom:cookie-settings';

export interface Consent { analytics: boolean; at: number }

export function parseConsent(raw: string | undefined | null): Consent | null {
  const m = /^v1\.([01])\.(\d{9,11})$/.exec(raw ?? '');
  if (!m) return null;
  const at = Number(m[2]);
  if (Date.now() / 1000 - at > CONSENT_MAX_AGE) return null; // older than 6 months: ask again
  return { analytics: m[1] === '1', at };
}

export function serializeConsent(c: { analytics: boolean }, now = Date.now()): string {
  return `v1.${c.analytics ? 1 : 0}.${Math.floor(now / 1000)}`;
}

export function readConsent(): Consent | null {
  if (typeof document === 'undefined') return null;
  const hit = document.cookie.split('; ').find((p) => p.startsWith(`${CONSENT_COOKIE}=`));
  return parseConsent(hit ? decodeURIComponent(hit.slice(CONSENT_COOKIE.length + 1)) : null);
}

export function saveConsent(c: { analytics: boolean }) {
  const secure = location.protocol === 'https:' ? '; secure' : '';
  document.cookie = `${CONSENT_COOKIE}=${serializeConsent(c)}; path=/; max-age=${CONSENT_MAX_AGE}; samesite=lax${secure}`;
  window.dispatchEvent(new CustomEvent('vinom:consent', { detail: c }));
}

export function hasConsent(category: 'analytics'): boolean {
  return readConsent()?.[category] === true;
}

export function openCookieSettings() {
  window.dispatchEvent(new Event(OPEN_EVENT));
}
