/**
 * Ad and analytics IDs, read on the server from Hostinger environment variables (public IDs, not secrets).
 * A missing or malformed ID turns that tool off: nothing loads for it. Every tool also waits for the visitor's
 * cookie choice (analytics → GA4; advertising → Google Ads and Meta) and the `ads.tracking` switch.
 */
export interface TrackingIds {
  ga4?: string; // G-XXXXXXX
  googleAds?: string; // AW-123456789
  googleAdsSignupLabel?: string;
  googleAdsPurchaseLabel?: string;
  metaPixel?: string; // 15-16 digits
}

export const TRACKING_ENV = {
  ga4: 'GA4_MEASUREMENT_ID',
  googleAds: 'GOOGLE_ADS_ID',
  googleAdsSignupLabel: 'GOOGLE_ADS_SIGNUP_LABEL',
  googleAdsPurchaseLabel: 'GOOGLE_ADS_PURCHASE_LABEL',
  metaPixel: 'META_PIXEL_ID',
} as const;

const SHAPES: Record<keyof TrackingIds, RegExp> = {
  ga4: /^G-[A-Z0-9]{4,14}$/,
  googleAds: /^AW-\d{6,14}$/,
  googleAdsSignupLabel: /^[A-Za-z0-9_-]{6,40}$/,
  googleAdsPurchaseLabel: /^[A-Za-z0-9_-]{6,40}$/,
  metaPixel: /^\d{10,20}$/,
};

export function parseTrackingIds(env: Record<string, string | undefined>): TrackingIds | null {
  const out: TrackingIds = {};
  for (const k of Object.keys(TRACKING_ENV) as (keyof TrackingIds)[]) {
    const v = env[TRACKING_ENV[k]]?.trim();
    if (v && SHAPES[k].test(v)) out[k] = v;
  }
  if (!out.googleAds) { delete out.googleAdsSignupLabel; delete out.googleAdsPurchaseLabel; }
  return out.ga4 || out.googleAds || out.metaPixel ? out : null;
}

/** Which consent each tool needs. */
export const usesAnalytics = (ids: TrackingIds | null) => !!ids?.ga4;
export const usesAdvertising = (ids: TrackingIds | null) => !!(ids?.googleAds || ids?.metaPixel);

/** Server side: did this visitor accept analytics or advertising? (reads the `vinom_consent` cookie, v2 only) */
export function consentAllowsTracking(cookieHeader: string | null | undefined, nowMs = Date.now()): boolean {
  const m = /(?:^|;\s*)vinom_consent=v2\.([01])([01])\.(\d{9,11})/.exec(cookieHeader ?? '');
  if (!m || nowMs / 1000 - Number(m[3]) > 60 * 60 * 24 * 182) return false;
  return m[1] === '1' || m[2] === '1';
}

/** A just-made account: e-mail confirmed in the last 5 minutes, or a Google/Apple account created in the last 10. */
export function isFreshSignup(u: { created_at?: string | null; email_confirmed_at?: string | null; app_metadata?: { provider?: string } } | null | undefined, nowMs = Date.now()): boolean {
  if (!u) return false;
  const confirmed = u.email_confirmed_at ? Date.parse(u.email_confirmed_at) : 0;
  const created = u.created_at ? Date.parse(u.created_at) : 0;
  if (u.app_metadata?.provider && u.app_metadata.provider !== 'email') return !!created && nowMs - created <= 10 * 60_000;
  return !!confirmed && nowMs - confirmed <= 5 * 60_000 && nowMs - created <= 30 * 24 * 3600_000;
}
