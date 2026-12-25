import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { consentAllowsTracking, isFreshSignup, parseTrackingIds, usesAdvertising, usesAnalytics } from '@/lib/tracking/ids';

const read = (p: string) => readFileSync(p, 'utf8');

describe('ad tracking: off unless IDs, consent and the switch all say yes', () => {
  it('reads only well-formed public IDs; none set = no tracker at all', () => {
    expect(parseTrackingIds({})).toBeNull();
    expect(parseTrackingIds({ GA4_MEASUREMENT_ID: 'UA-123', META_PIXEL_ID: 'abc' })).toBeNull();
    expect(parseTrackingIds({ META_PIXEL_ID: ' 1234567890123456 ' })).toEqual({ metaPixel: '1234567890123456' });
    const ids = parseTrackingIds({ GA4_MEASUREMENT_ID: 'G-AB12CD34EF', GOOGLE_ADS_ID: 'AW-123456789', GOOGLE_ADS_SIGNUP_LABEL: 'AbCdEf123', GOOGLE_ADS_PURCHASE_LABEL: 'x"><script>' });
    expect(ids).toEqual({ ga4: 'G-AB12CD34EF', googleAds: 'AW-123456789', googleAdsSignupLabel: 'AbCdEf123' });
    expect(parseTrackingIds({ GOOGLE_ADS_SIGNUP_LABEL: 'AbCdEf123' })).toBeNull(); // a label without its account is useless
    expect(usesAnalytics(ids)).toBe(true);
    expect(usesAdvertising({ ga4: 'G-AB12CD34EF' })).toBe(false);
  });

  it('the server reads consent from the v2 cookie only (old choices never included ads)', () => {
    const now = Date.parse('2026-12-24T03:00:00Z');
    const s = Math.floor(now / 1000);
    expect(consentAllowsTracking(`a=1; vinom_consent=v2.01.${s}`, now)).toBe(true);
    expect(consentAllowsTracking(`vinom_consent=v2.00.${s}`, now)).toBe(false);
    expect(consentAllowsTracking(`vinom_consent=v1.1.${s}`, now)).toBe(false);
    expect(consentAllowsTracking(`vinom_consent=v2.11.${s - 200 * 86400}`, now)).toBe(false); // expired
    expect(consentAllowsTracking(null, now)).toBe(false);
  });

  it('a sign-up is counted only right after the e-mail confirmation or a first Google sign-in', () => {
    const now = Date.parse('2026-12-24T03:00:00Z');
    const iso = (msAgo: number) => new Date(now - msAgo).toISOString();
    expect(isFreshSignup({ created_at: iso(3600_000), email_confirmed_at: iso(60_000), app_metadata: { provider: 'email' } }, now)).toBe(true);
    expect(isFreshSignup({ created_at: iso(40 * 86400_000), email_confirmed_at: iso(40 * 86400_000), app_metadata: { provider: 'email' } }, now)).toBe(false); // a later log-in
    expect(isFreshSignup({ created_at: iso(120_000), app_metadata: { provider: 'google' } }, now)).toBe(true);
    expect(isFreshSignup({ created_at: iso(86400_000), email_confirmed_at: iso(30_000), app_metadata: { provider: 'google' } }, now)).toBe(false);
    expect(isFreshSignup(null, now)).toBe(false);
  });

  it('the loader waits for a choice, uses Consent Mode v2, reports only paid live orders, and can be withdrawn', () => {
    const src = read('components/consent/ad-tracking.tsx');
    expect(src).toMatch(/'consent', 'default', \{ analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied'/);
    expect(src).toMatch(/if \(!consent\) return;/);
    expect(src).toMatch(/fetch\('\/api\/tracking'/);
    expect(src).toMatch(/fbq\?\.\('consent', 'revoke'\)/);
    expect(src).toMatch(/dropCookies\('advertising'\)/);
    expect(src).toMatch(/vinom_conv_order:\$\{order\}/); // once per order
    const conv = read('app/api/tracking/conversion/route.ts');
    expect(conv).toMatch(/\.eq\('user_id', user\.id\)/);
    expect(conv).toMatch(/data\.status === 'paid' && data\.livemode === true/);
    expect(conv).not.toMatch(/\.(update|insert|delete|upsert)\(/);
  });

  it('the switch is off by default, in an additive migration', () => {
    const sql = read('supabase/migrations/20261224053000_ads_tracking_flag.sql');
    expect(sql).toMatch(/'ads\.tracking', '[^']*', false, 100\)/);
    expect(sql).not.toMatch(/\b(drop|delete|truncate|update)\b/i);
  });

  it('the banner says the truth in both states, and offers an Advertising switch only when it is real', () => {
    for (const loc of ['en', 'ar']) {
      const c = JSON.parse(read(`messages/${loc}/legal.json`)).consent;
      for (const k of ['bodyTracking', 'bodyAnalyticsOnly', 'analyticsBodyTracking', 'advertisingBodyTracking']) expect(c[k], `${loc}.${k}`).toBeTruthy();
    }
    const mount = read('components/consent/consent-mount.tsx');
    expect(mount).toMatch(/if \(ids\) \{\s*copy\.body = t\('bodyTracking'\)/);
    expect(mount).toMatch(/\{ids \? <AdTracking ids=\{ids\} \/> : null\}/);
    expect(mount).toMatch(/if \(offers\.analytics && !offers\.advertising\) copy\.body = t\('bodyAnalyticsOnly'\)/);
    for (const loc of ['en', 'ar']) expect(JSON.parse(read(`messages/${loc}/legal.json`)).consent.bodyAnalyticsOnly).not.toMatch(/Meta/);
    const banner = read('components/consent/consent-banner.tsx');
    expect(banner).toMatch(/advertising: offersAdvertising && d/);
  });
});
