import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { LEGACY_PATHS, legacyTarget } from '@/config/legacy-paths';
import { preferredLocale } from '@/lib/preferred-locale';
import { faqJsonLd, jsonLdHtml, softwareApplicationJsonLd } from '@/lib/seo/structured-data';
import { plans } from '@/config/plans';

/** Old links Google still lists for vinomai.com (the site before December 2026) move for good to a page that exists. */
describe('old links', () => {
  it('the ones Google shows move to the closest page now', () => {
    expect(legacyTarget('/videos')).toEqual({ locale: null, to: '/tools/video' });
    expect(legacyTarget('/creations')).toEqual({ locale: null, to: '/app/assets' });
    expect(legacyTarget('/ar/videos')).toEqual({ locale: 'ar', to: '/tools/video' });
    expect(legacyTarget('/en/Creations/')).toEqual({ locale: 'en', to: '/app/assets' });
    expect(legacyTarget('/pricing')).toBeNull(); // a page that exists is left alone
    expect(legacyTarget('/tools/video')).toBeNull();
  });

  it('every target is a page the site has', () => {
    const root = path.join(process.cwd(), 'app/[locale]');
    const pages = new Set<string>();
    const walk = (dir: string, url: string) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        if (!e.isDirectory()) { if (e.name === 'page.tsx') pages.add(url || '/'); continue; }
        const seg = /^\(.*\)$/.test(e.name) ? '' : `/${e.name}`;
        walk(path.join(dir, e.name), url + seg);
      }
    };
    walk(root, '');
    for (const [from, to] of Object.entries(LEGACY_PATHS)) {
      const ok = pages.has(to) || (to.startsWith('/tools/') && pages.has('/tools/[category]')) || (to.startsWith('/legal/') && pages.has('/legal/[doc]'));
      expect(ok, `${from} → ${to}`).toBe(true);
      expect(pages.has(from), `${from} is a live page: it must not be redirected`).toBe(false);
    }
  });

  it('a bare old link opens in the visitor’s language (saved choice first, then the browser)', () => {
    expect(preferredLocale(undefined, 'ar-SA,ar;q=0.9,en;q=0.8')).toBe('ar');
    expect(preferredLocale(undefined, 'en-US,en;q=0.9,ar;q=0.8')).toBe('en');
    expect(preferredLocale(undefined, 'fr-FR,ar;q=0.5')).toBe('ar');
    expect(preferredLocale(undefined, 'fr-FR')).toBe('en');
    expect(preferredLocale(undefined, null)).toBe('en');
    expect(preferredLocale('ar', 'en-US')).toBe('ar');
  });

  it('the proxy answers them with a 301 that is never stored, and www with a 301', () => {
    const proxy = fs.readFileSync(path.join(process.cwd(), 'proxy.ts'), 'utf8');
    expect(proxy).toMatch(/NextResponse\.redirect\(url, 301\)/);
    expect(proxy).toMatch(/www\.vinomai\.com'\) return noStaleHtml\(NextResponse\.redirect\(.*, 301\)\)/);
  });
});

describe('structured data', () => {
  it('offers carry the real prices from config/plans.ts, in both languages', () => {
    for (const l of ['ar', 'en']) {
      const d = softwareApplicationJsonLd(l);
      expect(d['@type']).toBe('SoftwareApplication');
      expect(d.offers.map((o) => Number(o.price))).toEqual(plans.map((p) => p.priceMonthly));
      for (const o of d.offers) expect(o.priceCurrency).toBe('USD');
    }
    expect(JSON.stringify(softwareApplicationJsonLd('en'))).not.toMatch(/7\.99|14\.99|29\.99|59\.99|Starter|Creator/);
  });
  it('FAQ answers are plain text; a "</script>" cannot break out', () => {
    expect(faqJsonLd([{ q: 'Q?', a: 'A <b>bold</b>' }]).mainEntity[0].acceptedAnswer.text).toBe('A bold');
    expect(jsonLdHtml({ x: '</script>' })).not.toContain('</script>');
  });
});

describe('Search Console', () => {
  it('the verification tag has Google’s value by default and is on "/" itself', async () => {
    const { GOOGLE_SITE_VERIFICATION, verificationHtml, isVerificationFetcher } = await import('@/config/site-verification');
    expect(GOOGLE_SITE_VERIFICATION).toBe('HskOgGN8FLdhfjQH-_Ht7ADpbaftMN7KYGsR0JlC-7M');
    expect(verificationHtml('/ar')).toContain('<meta name="google-site-verification" content="HskOgGN8FLdhfjQH-_Ht7ADpbaftMN7KYGsR0JlC-7M">');
    expect(isVerificationFetcher('Mozilla/5.0 (compatible; Google-Site-Verification/1.0)')).toBe(true);
    expect(isVerificationFetcher('Mozilla/5.0 Chrome/124')).toBe(false);
    const layout = fs.readFileSync(path.join(process.cwd(), 'app/[locale]/layout.tsx'), 'utf8');
    expect(layout).toMatch(/verification: \{ google: GOOGLE_SITE_VERIFICATION \}/);
  });
});
