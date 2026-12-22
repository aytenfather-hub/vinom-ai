import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';
import routesModule from '../../scripts/routes.mjs';

type Route = { path: string; auth: 'public' | 'user' | 'admin'; dynamic: boolean };
const routes = (routesModule as unknown as Route[]).filter((r) => !r.path.includes('/:'));
const locales = ['', '/ar'];

/** Latin words allowed on Arabic pages (brand, models, units, tech). */
const LATIN_ALLOW = /^(VINOM|AI|Ember|Image|Motion|Lumen|XL|Inkline|Edit|Drift|Cinema|Pulse|Fast|Atlas|Mimic|Voxa|Score|Foley|Kling|Veo|Google|Seedance|Flux|Apple|Google|TikTok|UGC|TV|Spot|Hyper|Commercial|Unboxing|API|REST|JSON|PDF|VAT|URL|PNG|JPG|MP4|MP3|WAV|LUT|FPS|HD|ID|OK|Pro|Free|Basic|Ultimate|Business|Demo|Beta|New|K|px|cr|USD|SAR|AED|EGP|curl|JavaScript|Python|Node|Bearer|POST|GET|DELETE|PATCH|v1|Instagram|YouTube|X|Visa|Mastercard|Stripe|Supabase|Vercel|Cloudflare|TOTP|QR|Authenticator|SDK|CSV|ZIP|Lottie|WebGL|GSAP|Unbounded|Alexandria|Inter|IBM|Plex|Sans|Arabic|Mono|JetBrains|Layla|Haddad|Sara|Omar|Nora|Rami|Captain|layla|creates|Nano|Banana|ElevenLabs|Bria|Expand|Muse|Topaz|Upscale|Background|Remover|Flash|Music|Sound|Effects|Gemini|Omni|Grok|Imagine|MiniMax|Lite|Wan|Animate|Seedream|Kontext|Lemon|Squeezy|LLC|Link|Rival|Shop|Ltd|Shelton|Street|Covent|Garden|London|United|Kingdom|Gmail|iOS|Android|Chrome|Safari|Firefox|Windows|macOS|Linux|iPhone|Mac|PC)$/i;

async function signIn(page: Page, as: 'pro' | 'admin') {
  const r = await page.request.post('/api/auth/demo', { data: { as } });
  expect(r.ok()).toBeTruthy();
}

/** User-generated content (prompts, titles, names, bios, tickets) is shown as written — not a translation gap. */
const UGC_ENDPOINTS = [
  '/api/explore?limit=200', '/api/users/layla.creates', '/api/projects', '/api/projects/prj_1', '/api/folders', '/api/characters',
  '/api/film/projects', '/api/film/projects/prj_2', '/api/mstudio/projects', '/api/mstudio/projects/prj_1', '/api/agent',
  '/api/settings/api-keys', '/api/admin/tickets',
];
const ugcCache = new Map<string, string[]>();
async function userContent(page: Page, who: string): Promise<string[]> {
  const hit = ugcCache.get(who);
  if (hit) return hit;
  const out = new Set<string>();
  const walk = (v: unknown, key = ''): void => {
    if (typeof v === 'string') {
      // free text only: skip ids, urls, dates, enums
      if (v.length > 3 && /\s/.test(v.trim()) && !/^(id|url|href|src|cover|createdAt|updatedAt)$/i.test(key)) out.add(v.trim().slice(0, 40));
    } else if (Array.isArray(v)) v.forEach((x) => walk(x, key));
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, k);
  };
  for (const e of UGC_ENDPOINTS) {
    const r = await page.request.get(e).catch(() => null);
    if (r?.ok()) walk(await r.json().catch(() => null));
  }
  const list = [...out];
  ugcCache.set(who, list);
  return list;
}

async function untranslated(page: Page, who: string): Promise<string[]> {
  const content = await userContent(page, who);
  return page.evaluate(({ allowSrc, content }) => {
    const allow = new RegExp(allowSrc, 'i');
    const isUgc = (t: string) => content.some((c) => t.startsWith(c) || c.startsWith(t.slice(0, 40)));
    // emails, links, file names, ids and slugs (veo-3-1-lite), HTTP status lines, and TypeScript types in API docs
    const technical = /^(·\s*)?(\S+@\S+\.\S+|https?:\/\/\S+|@?[\w.-]+\.[\w.-]+|[a-z0-9]+([_-][a-z0-9]+)+|\d{3} [A-Z][\w ]+|[{[][^\u0600-\u06FF]*[\]}](\[\])?( \| \w+(\[\])?)*)$/;
    const out: string[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n: Node | null;
    while ((n = walker.nextNode())) {
      const el = n.parentElement;
      if (!el || el.closest('script,style,code,pre,kbd,[data-i18n-ignore],[translate="no"],[lang="en"],.react-flow__attribution,[data-ugc],input,textarea,[aria-hidden="true"]')) continue;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      const text = (n.textContent ?? '').trim();
      if (!text || technical.test(text) || isUgc(text)) continue;
      // a run of 2+ lowercase-containing Latin words not in the allow list = probably untranslated
      const words = text.match(/[A-Za-z][A-Za-z'’-]+/g) ?? [];
      const bad = words.filter((w) => /[a-z]/.test(w) && !allow.test(w));
      if (bad.length >= 2 && !/[\u0600-\u06FF]/.test(text)) out.push(text.slice(0, 80));
    }
    return [...new Set(out)].slice(0, 10);
  }, { allowSrc: LATIN_ALLOW.source, content });
}

for (const r of routes) {
  for (const loc of locales) {
    const url = `${loc}${r.path === '/' && loc ? '' : r.path}` || '/';
    test(`${url} renders cleanly`, async ({ page }, info) => {
      const errors: string[] = [];
      page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
      page.on('pageerror', (e) => errors.push('pageerror: ' + e.message.slice(0, 300)));
      if (r.auth !== 'public') await signIn(page, r.auth === 'admin' ? 'admin' : 'pro');
      const res = await page.goto(url, { waitUntil: 'networkidle' });
      expect(res?.status(), 'HTTP status').toBeLessThan(400);
      if (r.auth !== 'public') expect(new URL(page.url()).pathname, 'signed-in page must not bounce to login').not.toMatch(/\/login$/);
      await page.waitForTimeout(600);
      // no horizontal overflow
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, 'horizontal overflow (px)').toBeLessThanOrEqual(1);
      // no console errors (incl. next-intl MISSING_MESSAGE)
      expect(errors, 'console errors').toEqual([]);
      // direction + translation
      const dir = await page.getAttribute('html', 'dir');
      expect(dir).toBe(loc === '/ar' ? 'rtl' : 'ltr');
      if (loc === '/ar') {
        let bad = await untranslated(page, r.auth);
        // the user-content list is cached per worker; tests running in parallel keep adding items (a "Compress Video"
        // job from the edit-tool test). Refresh it once before calling text untranslated: real UI text still fails.
        if (bad.length) { ugcCache.delete(r.auth); bad = await untranslated(page, r.auth); }
        expect(bad, 'untranslated text on Arabic page').toEqual([]);
      }
      // collect internal links for the link checker
      const links = await page.$$eval('a[href^="/"]', (as) => as.map((a) => (a as HTMLAnchorElement).getAttribute('href')!));
      fs.mkdirSync('.e2e-cache/links', { recursive: true });
      fs.writeFileSync(`.e2e-cache/links/${info.project.name}${url.replace(/\//g, '_') || '_root'}.json`, JSON.stringify(links));
      // screenshot for docs/screenshots
      if (process.env.SCREENSHOTS) {
        const dirOut = `docs/screenshots/${info.project.name}`;
        fs.mkdirSync(dirOut, { recursive: true });
        await page.screenshot({ path: `${dirOut}/${(url.replace(/\//g, '_') || '_root').replace(/^_/, '') || 'home'}.jpg`, type: 'jpeg', quality: 55 });
      }
    });
  }
}
