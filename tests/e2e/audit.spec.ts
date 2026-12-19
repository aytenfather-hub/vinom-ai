import { test, type Page } from '@playwright/test';
import fs from 'node:fs';
import routesModule from '../../scripts/routes.mjs';

/**
 * Page/button audit (run on demand: AUDIT=1). On every page (EN, desktop) it records the API calls made on load
 * and, for each visible enabled button, whether clicking it did anything and which API calls it made.
 * scripts/audit-report.mjs then rates each button by what those API routes do on the live (database) site.
 */
type Route = { path: string; auth: 'public' | 'user' | 'admin' };
const routes = (routesModule as unknown as Route[]).filter((r) => !r.path.startsWith('/dev/'));
const SKIP = /sign out|log out|تسجيل الخروج|delete account|demo|reset|drag to reorder/i;

const apiOf = (u: string) => {
  const url = new URL(u);
  return url.pathname.startsWith('/api/') ? url.pathname : null;
};

async function probe(page: Page, i: number) {
  const btn = page.locator('button:visible:not([disabled])').nth(i);
  if (!(await btn.count())) return null;
  const label = ((await btn.getAttribute('aria-label')) || (await btn.innerText().catch(() => '')) || (await btn.getAttribute('title')) || '').trim().replace(/\s+/g, ' ').slice(0, 60);
  const testId = await btn.getAttribute('data-testid');
  if (SKIP.test(label)) return { label, testId, effect: true, calls: [] as string[], skipped: true };
  const url = page.url();
  const calls: string[] = [];
  let other = 0;
  const onReq = (r: { url: () => string; method: () => string }) => { const a = apiOf(r.url()); if (a) calls.push(`${r.method()} ${a}`); else other++; };
  const onOther = () => { other++; };
  page.on('request', onReq);
  page.on('filechooser', onOther);
  page.on('download', onOther);
  await page.evaluate(() => {
    (window as unknown as { __m: number }).__m = 0;
    const mo = new MutationObserver((l) => { (window as unknown as { __m: number }).__m += l.length; });
    mo.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
    (window as unknown as { __mo: MutationObserver }).__mo = mo;
  }).catch(() => {});
  await btn.evaluate((el) => (el as HTMLElement).click()).catch(() => {});
  await page.waitForTimeout(150);
  const quiet = await page.evaluate(() => (window as unknown as { __m: number }).__m === 0).catch(() => false);
  if (quiet && !calls.length && page.url() === url) await btn.click({ timeout: 2000, force: true }).catch(() => {});
  await page.waitForTimeout(450);
  const mutations = await page.evaluate(() => { const w = window as unknown as { __m: number; __mo?: MutationObserver }; w.__mo?.disconnect(); return w.__m; }).catch(() => 1);
  page.off('request', onReq);
  page.off('filechooser', onOther);
  page.off('download', onOther);
  const navigated = page.url() !== url ? new URL(page.url()).pathname : null;
  const effect = mutations > 0 || calls.length > 0 || other > 0 || !!navigated;
  if (navigated) await page.goBack().catch(() => {});
  await page.keyboard.press('Escape').catch(() => {});
  await page.waitForTimeout(100);
  return { label, testId, effect, calls: [...new Set(calls)], navigated };
}

/** AUDIT_REAL=1: answer every route that is not live yet like the live site does (503 coming_soon). */
const REAL_SIM = !!process.env.AUDIT_REAL;
const soon: { method: string; re: RegExp }[] = REAL_SIM
  ? (JSON.parse(fs.readFileSync('.e2e-cache/soon.json', 'utf8')).soon as { method: string; re: string }[]).map((x) => ({ method: x.method, re: new RegExp(x.re) }))
  : [];
const ERROR_TEXT = /something went wrong|couldn't load|could not load|that didn't work|try again|^error$|unexpected|500|internal/i;

for (const r of routes) {
  test(`audit ${r.path}`, async ({ page }, info) => {
    test.skip(!process.env.AUDIT || info.project.name !== 'desktop', 'AUDIT=1, desktop only');
    test.setTimeout(300_000);
    if (r.auth !== 'public') await page.request.post('/api/auth/demo', { data: { as: r.auth === 'admin' ? 'admin' : 'pro' } });
    const load: string[] = [];
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
    const onLoad = (q: { url: () => string; method: () => string }) => { const a = apiOf(q.url()); if (a) load.push(`${q.method()} ${a}`); };
    page.on('request', onLoad);
    if (REAL_SIM) {
      await page.route('**/api/**', (route) => {
        const req = route.request();
        const path = new URL(req.url()).pathname;
        return soon.some((x) => x.method === req.method() && x.re.test(path))
          ? route.fulfill({ status: 503, json: { error: { code: 'coming_soon', message: 'Coming soon' } } })
          : route.fallback();
      });
    }
    const res = await page.goto(r.path, { waitUntil: 'networkidle' });
    await page.waitForTimeout(600);
    const errorTexts = REAL_SIM ? (await page.locator('main :is(p,span,h2,h3,div):visible').evaluateAll((els) => els.filter((e) => e.children.length === 0).map((e) => (e.textContent ?? '').trim()).filter(Boolean))).filter((t) => ERROR_TEXT.test(t)).slice(0, 10) : [];
    const comingSoonShown = REAL_SIM ? await page.getByText(/coming soon/i).count() : 0;
    if (REAL_SIM) {
      fs.mkdirSync('.e2e-cache/audit-real/shots', { recursive: true });
      await page.screenshot({ path: `.e2e-cache/audit-real/shots/${r.path.replace(/\//g, '_') || '_root'}.png` });
    }
    page.off('request', onLoad);
    const status = res?.status() ?? 0;
    const total = REAL_SIM ? 0 : Math.min(60, await page.locator('button:visible:not([disabled])').count());
    const buttons = [];
    for (let i = 0; i < total; i++) {
      if (!page.url().endsWith(r.path) && !page.url().includes(r.path + '?')) await page.goto(r.path, { waitUntil: 'networkidle' });
      const b = await probe(page, i);
      if (b) buttons.push(b);
    }
    const links = await page.locator('a[href]:visible').evaluateAll((as) => as.map((a) => a.getAttribute('href')).filter((h) => h && h.startsWith('/')).slice(0, 80));
    if (r.auth !== 'public') await page.request.post('/api/dev/reset');
    const dir = REAL_SIM ? '.e2e-cache/audit-real' : '.e2e-cache/audit';
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(`${dir}/${r.path.replace(/\//g, '_') || '_root'}.json`, JSON.stringify({ path: r.path, auth: r.auth, status, load: [...new Set(load)], buttons, links: [...new Set(links)], errors, errorTexts, comingSoonShown }, null, 1));
  });
}
