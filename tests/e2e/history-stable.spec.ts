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
const R2 = 'https://acc.r2.cloudflarestorage.com';
type Store = 'supabase' | 'r2';
const amzNow = () => new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
/** A newly signed link for the same file, the way each storage signs it (R2 since videos moved there, Dec 2026). */
const signed = (store: Store, key: string, n: number) => store === 'r2'
  ? `${R2}/vinom/generations/${key}?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Date=${amzNow()}&X-Amz-Expires=3600&X-Amz-SignedHeaders=host&X-Amz-Signature=s${n}`
  : `${HOST}/storage/v1/object/sign/generations/${key}?token=${jwt(n)}`;

const jwt = (n: number) => `h.${Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600, n })).toString('base64url')}.s`;

async function liveLikeHistory(page: Page, store: Store = 'supabase', extra: { top?: () => unknown[] } = {}) {
  let n = 0;
  const fileHits = new Map<string, number>();
  let listCalls = 0;
  await page.route(`${store === 'r2' ? R2 : HOST}/**`, (r) => {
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
        const key = `u/${g.id}/${i}`;
        // videos come with their stored poster (a JPEG next to the clip), images are their own thumbnail
        return o.kind === 'video'
          ? { ...o, url: signed(store, `${key}.mp4`, n), thumbUrl: signed(store, `${key}.poster.jpg`, n) }
          : { ...o, url: signed(store, `${key}.webp`, n), thumbUrl: o.thumbUrl ? signed(store, `${key}.webp`, n) : undefined };
      }),
    }));
    // one job in flight → the panel polls every second
    const running = { ...(items[0] ?? {}), id: 'gen_running_e2e', status: 'running', progress: 10 + n, outputs: [], createdAt: new Date().toISOString(), finishedAt: undefined };
    const top = (extra.top?.() ?? []) as typeof items;
    return r.fulfill({ json: { ...body, items: [...top, running, ...items], total: (body.total ?? items.length) + 1 + top.length } });
  });
  return { fileHits, listCalls: () => listCalls };
}

for (const [studio, store] of [['image', 'supabase'], ['video', 'supabase'], ['video', 'r2']] as const) {
  test(`${studio} studio (${store} files): old results keep their element and link while a job runs`, async ({ page }) => {
    await page.request.post('/api/auth/demo', { data: { as: 'pro' } });
    const live = await liveLikeHistory(page, store);
    await page.goto(`/app/${studio}`);
    const tile = page.locator('[data-testid="results-panel"] [data-testid="result-tile"]').locator('visible=true').first();
    await expect(tile).toBeVisible({ timeout: 20_000 });
    const media = tile.locator(studio === 'video' ? 'video' : 'img');
    const src0 = await media.getAttribute('src');
    expect(src0).toContain(store === 'r2' ? 'X-Amz-Signature=' : '/storage/v1/object/sign/');
    // a video card shows its stored poster and fetches nothing until it plays (no black box)
    if (studio === 'video') {
      expect(await media.getAttribute('poster')).toContain('.poster.jpg');
      expect(await media.getAttribute('preload')).toBe('none');
    }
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

test('video studio: a new card on top does not move the cards the viewer is looking at', async ({ page }) => {
  await page.request.post('/api/auth/demo', { data: { as: 'pro' } });
  const added: unknown[] = [];
  await liveLikeHistory(page, 'r2', { top: () => added });
  await page.goto('/app/video');
  const cells = page.locator('[data-testid="results-panel"] [data-gen-id]').locator('visible=true');
  await expect(cells.nth(8)).toBeVisible({ timeout: 20_000 });
  // scroll so a card in the middle of the list is at the top of the screen
  const target = cells.nth(6);
  const id = await target.getAttribute('data-gen-id');
  await target.evaluate((el) => el.scrollIntoView({ block: 'start' }));
  await page.waitForTimeout(400);
  const y0 = await target.evaluate((el) => el.getBoundingClientRect().top);
  // a new generation starts: one more card arrives on top with the next poll
  added.push({ id: 'gen_new_e2e', userId: 'u', tool: 'video.create', model: 'veo-3-1', prompt: 'new', params: { aspectRatio: '16:9' }, cost: 1, status: 'queued', progress: 0, provider: '', outputs: [], createdAt: new Date().toISOString() });
  await expect(page.locator('[data-gen-id="gen_new_e2e"]').first()).toBeAttached({ timeout: 10_000 });
  await page.waitForTimeout(600); // the entry animation
  const y1 = await page.locator(`[data-gen-id="${id}"]`).locator('visible=true').first().evaluate((el) => el.getBoundingClientRect().top);
  expect(Math.abs(y1 - y0)).toBeLessThanOrEqual(4);
});
