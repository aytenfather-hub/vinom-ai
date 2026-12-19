import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

/**
 * History must not flicker while a generation runs. The live site signs every file on every read, so each
 * progress poll used to hand every old result a new link: every <img>/<video> reloaded and flashed empty.
 * Here the list is served the way the live site does it (a fresh token on every response, one job running so
 * the panel keeps polling) and the old cards must keep the same element, the same src, and load each file once.
 */
const IMG = fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'i11.webp'));
const MP4 = fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'v11.mp4'));
const HOST = 'https://proj.supabase.co';

const jwt = (n: number) => `h.${Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600, n })).toString('base64url')}.s`;

async function liveLikeHistory(page: Page) {
  let n = 0;
  const fileHits = new Map<string, number>();
  let listCalls = 0;
  await page.route(`${HOST}/**`, (r) => {
    const p = new URL(r.request().url()).pathname;
    fileHits.set(p, (fileHits.get(p) ?? 0) + 1);
    const video = p.endsWith('.mp4');
    return r.fulfill({ status: 200, body: video ? MP4 : IMG, headers: { 'content-type': video ? 'video/mp4' : 'image/webp' } });
  });
  await page.route(/\/api\/generations(\?|$)/, async (r) => {
    if (r.request().method() !== 'GET') return r.continue();
    listCalls++;
    const res = await r.fetch();
    const body = await res.json();
    n++;
    const items = (body.items ?? []).map((g: { id: string; outputs: { url: string; thumbUrl?: string; kind: string }[] }) => ({
      ...g,
      outputs: g.outputs.map((o, i) => {
        const file = `${HOST}/storage/v1/object/sign/generations/u/${g.id}/${i}.${o.kind === 'video' ? 'mp4' : 'webp'}`;
        return { ...o, url: `${file}?token=${jwt(n)}`, thumbUrl: o.thumbUrl ? `${file}?token=${jwt(n)}` : undefined };
      }),
    }));
    // one job in flight → the panel polls every second
    const running = { ...(items[0] ?? {}), id: 'gen_running_e2e', status: 'running', progress: 10 + n, outputs: [], createdAt: new Date().toISOString(), finishedAt: undefined };
    return r.fulfill({ json: { ...body, items: [running, ...items], total: (body.total ?? items.length) + 1 } });
  });
  return { fileHits, listCalls: () => listCalls };
}

for (const studio of ['image', 'video'] as const) {
  test(`${studio} studio: old results keep their element and link while a job runs`, async ({ page }) => {
    await page.request.post('/api/auth/demo', { data: { as: 'pro' } });
    const live = await liveLikeHistory(page);
    await page.goto(`/app/${studio}`);
    const tile = page.locator('[data-testid="results-panel"] [data-testid="result-tile"]').locator('visible=true').first();
    await expect(tile).toBeVisible({ timeout: 20_000 });
    const media = tile.locator(studio === 'video' ? 'video' : 'img');
    const src0 = await media.getAttribute('src');
    expect(src0).toContain('/storage/v1/object/sign/');
    await media.evaluate((el) => { (el as unknown as { __mark: number }).__mark = 1; });
    const before = live.listCalls();

    // let several progress polls arrive, each with new tokens for every file
    await expect.poll(() => live.listCalls(), { timeout: 15_000 }).toBeGreaterThanOrEqual(before + 4);

    expect(await media.getAttribute('src')).toBe(src0);
    expect(await media.evaluate((el) => (el as unknown as { __mark?: number }).__mark)).toBe(1); // same DOM node
    // the running job still updates
    await expect(page.locator('[data-testid="results-panel"] [data-status="running"]').locator('visible=true').first()).toBeVisible();
    // each file was fetched at most twice (browser range requests for video), never once per poll
    const worst = Math.max(...live.fileHits.values());
    expect(worst).toBeLessThanOrEqual(studio === 'video' ? 3 : 1);
  });
}
