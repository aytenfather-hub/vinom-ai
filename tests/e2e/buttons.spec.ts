import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';
import routesModule from '../../scripts/routes.mjs';

/**
 * Dead-button detector: on every page (EN, desktop), click each visible enabled button and record whether anything
 * happened — DOM mutation, network request, URL change, new dialog/toast, or a download. Buttons with no effect are
 * reported in .e2e-cache/dead-buttons.json and fail the test.
 */
type Route = { path: string; auth: 'public' | 'user' | 'admin' };
const routes = (routesModule as unknown as Route[]).filter((r) => !r.path.includes('/:') && !r.path.startsWith('/dev/'));
const SKIP = /sign out|log out|تسجيل الخروج|delete account|demo|reset/i;

async function probe(page: Page, i: number): Promise<{ label: string; effect: boolean } | null> {
  const btn = page.locator('button:visible:not([disabled])').nth(i);
  if (!(await btn.count())) return null;
  const label = ((await btn.getAttribute('aria-label')) || (await btn.innerText().catch(() => '')) || (await btn.getAttribute('title')) || '').trim().slice(0, 60);
  if (SKIP.test(label)) return { label, effect: true };
  const url = page.url();
  let requests = 0;
  const onReq = () => { requests++; };
  page.on('request', onReq);
  await page.evaluate(() => {
    (window as unknown as { __m: number }).__m = 0;
    const mo = new MutationObserver((l) => { (window as unknown as { __m: number }).__m += l.length; });
    mo.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
    (window as unknown as { __mo: MutationObserver }).__mo = mo;
  });
  await btn.click({ timeout: 2000, force: true }).catch(() => {});
  await page.waitForTimeout(350);
  const mutations = await page.evaluate(() => { const w = window as unknown as { __m: number; __mo?: MutationObserver }; w.__mo?.disconnect(); return w.__m; }).catch(() => 1);
  page.off('request', onReq);
  const effect = mutations > 0 || requests > 0 || page.url() !== url;
  if (page.url() !== url) await page.goBack().catch(() => {});
  await page.keyboard.press('Escape').catch(() => {});
  await page.waitForTimeout(100);
  return { label, effect };
}

for (const r of routes) {
  test(`buttons on ${r.path} all do something`, async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop', 'desktop only');
    test.setTimeout(240_000);
    if (r.auth !== 'public') await page.request.post('/api/auth/demo', { data: { as: r.auth === 'admin' ? 'admin' : 'pro' } });
    await page.goto(r.path, { waitUntil: 'networkidle' });
    const total = Math.min(60, await page.locator('button:visible:not([disabled])').count());
    const dead: string[] = [];
    for (let i = 0; i < total; i++) {
      if (!page.url().endsWith(r.path) && !page.url().includes(r.path + '?')) await page.goto(r.path, { waitUntil: 'networkidle' });
      const res = await probe(page, i);
      if (res && !res.effect) dead.push(res.label || `#${i}`);
    }
    fs.mkdirSync('.e2e-cache/dead', { recursive: true });
    fs.writeFileSync(`.e2e-cache/dead/${r.path.replace(/\//g, '_') || '_root'}.json`, JSON.stringify(dead));
    expect(dead, `buttons with no effect on ${r.path}`).toEqual([]);
  });
}
