import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
// @ts-expect-error plain ESM script without types
import { MAX_HTML_SMAXAGE, foreignHtml, pageAssets, parseCacheControl, responseProblems } from '../../scripts/live-check-lib.mjs';
import { chunkGuardScript } from '@/lib/chunk-guard';
import { GUARD_COPY } from '@/lib/chunk-guard-copy.mjs';
import { GUARD_FONTS } from '@/lib/chunk-guard-fonts';

/**
 * The blank-page incident (Dec 2026): the CDN served "/" from the site vinomai.com used to point at, kept 30 days
 * (s-maxage=2592000); its HTML asked for /assets/index-*.js, which no longer exists. These are the rules the
 * post-deploy check (scripts/check-live.mjs) applies to every page, and the settings that keep it from coming back.
 */
const hdr = (o: Record<string, string>) => (n: string) => o[n.toLowerCase()] ?? null;

describe('post-deploy live check rules', () => {
  it('flags the incident exactly: an old 30-day HTML copy without our build header', () => {
    const p = responseProblems({ url: 'https://vinomai.com/', status: 200, isHtml: true, build: 'abc', headers: hdr({ 'cache-control': 'public, s-maxage=2592000, max-age=0', 'x-hcdn-cache-status': 'HIT', age: '434000' }) });
    expect(p.join('\n')).toMatch(/2592000s/);
    expect(p.join('\n')).toMatch(/without x-vinom-build/);
    expect(foreignHtml('<script type="module" src="/assets/index-BCQo7fGU.js"></script>')).toBe(true);
    expect(foreignHtml('<script src="/_next/static/chunks/a.js"></script>')).toBe(false);
  });

  it('a page of the live build, kept 5 minutes, passes', () => {
    expect(responseProblems({ url: 'https://vinomai.com/en', status: 200, isHtml: true, build: 'abc', headers: hdr({ 'cache-control': 's-maxage=300, stale-while-revalidate=60', 'x-vinom-build': 'abc' }) })).toEqual([]);
    expect(MAX_HTML_SMAXAGE).toBe(300);
  });

  it('a page from another build is flagged (stale CDN copy after a deploy)', () => {
    expect(responseProblems({ url: 'https://vinomai.com/en', status: 200, isHtml: true, build: 'new', headers: hdr({ 'cache-control': 's-maxage=300', 'x-vinom-build': 'old' }) })[0]).toMatch(/build old, live is new/);
  });

  it('the language redirect of "/" must not be stored and must vary by language', () => {
    const bad = responseProblems({ url: 'https://vinomai.com/', status: 307, isHtml: false, build: null, headers: hdr({ 'cache-control': 'public, s-maxage=2592000', vary: 'Accept-Encoding' }) });
    expect(bad).toHaveLength(2);
    expect(responseProblems({ url: 'https://vinomai.com/', status: 307, isHtml: false, build: null, headers: hdr({ 'cache-control': 'no-store, max-age=0', vary: 'Accept-Language, Cookie' }) })).toEqual([]);
  });

  it('finds the JS/CSS files a page needs', () => {
    const html = '<link rel="stylesheet" href="/_next/static/chunks/x.css"/><script src="/_next/static/chunks/a.js" async></script><script>self.__next_f.push([1,"0:[\\"/_next/static/chunks/b.js\\"]"])</script>';
    expect(pageAssets(html, 'https://vinomai.com/en').sort()).toEqual(['https://vinomai.com/_next/static/chunks/a.js', 'https://vinomai.com/_next/static/chunks/b.js', 'https://vinomai.com/_next/static/chunks/x.css']);
    expect(parseCacheControl('s-maxage=300, stale-while-revalidate=60')).toEqual({ 's-maxage': 300, 'stale-while-revalidate': 60 });
  });
});

describe('settings that keep HTML fresh', () => {
  const cfg = fs.readFileSync(path.join(process.cwd(), 'next.config.ts'), 'utf8');
  const layout = fs.readFileSync(path.join(process.cwd(), 'app/[locale]/(marketing)/layout.tsx'), 'utf8');
  it('public pages: 5 minutes in the CDN, at most 1 more minute stale (expireTime − revalidate)', () => {
    const revalidate = Number(/export const revalidate = (\d+)/.exec(layout)![1]);
    const expire = Number(/expireTime: (\d+)/.exec(cfg)![1]);
    expect(revalidate).toBeLessThanOrEqual(300);
    expect(expire - revalidate).toBeLessThanOrEqual(60);
  });
  it('the proxy marks every page with its build and never lets a redirect be stored', () => {
    const proxy = fs.readFileSync(path.join(process.cwd(), 'proxy.ts'), 'utf8');
    expect(proxy).toMatch(/x-vinom-build/);
    expect(proxy).toMatch(/'Cache-Control', 'no-store, max-age=0'/);
    expect(proxy).toMatch(/'Vary', 'Accept-Language, Cookie'/);
  });
});

describe('chunk guard (never a blank page)', () => {
  it.each(['ar', 'en'])('%s: valid plain script, reloads once past the CDN, then the VINOM screen in that language', (l) => {
    const js = chunkGuardScript(l);
    expect(() => new Function(js)).not.toThrow();
    expect(js).toMatch(/_fresh/);
    expect(js).toMatch(/60000/);
    for (const v of Object.values(GUARD_COPY[l as 'ar' | 'en'])) expect(js).toContain(v);
    expect(js).toContain(GUARD_FONTS[l as 'ar' | 'en'].display); // VINOM's own font travels inside the page
    expect(js).toContain('info@vinomai.com');
    expect(js.replace(/data:font\/woff2;base64,[A-Za-z0-9+/=]+/g, '')).not.toMatch(/=>|\bconst\b|\blet\b/); // ES5
    expect(js.length).toBeLessThan(l === 'ar' ? 36000 : 17000); // the site's own fonts, cut to this screen's letters: ~20 KB Arabic (Plex Arabic text), ~8 KB English
    for (const face of ['Guard Display', 'Guard Label', 'Guard Body']) expect(js).toContain(face);
  });
});
