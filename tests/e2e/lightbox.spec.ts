import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Lightbox: every result keeps its own shape (9:16, 1:1, 16:9) — fitted, never cropped — on desktop and mobile.
 * Videos open as a real player (play / pause, sound, time bar, full screen, loop). The results are served from
 * test fixtures; like real results saved before the fix, the videos carry NO stored width/height, so the
 * viewer must read the size from the file itself.
 */
const FIX = path.join(__dirname, '..', 'fixtures');
const now = new Date().toISOString();
const gen = (id: string, tool: string, kind: 'image' | 'video', file: string, extra: Record<string, unknown> = {}) => ({
  id, userId: 'u_test', tool, model: kind === 'video' ? 'seedance-1-lite' : 'flux-schnell', prompt: `fixture ${file}`, params: {}, cost: 1,
  status: 'succeeded', progress: 100, provider: 'replicate', refunded: false, favorite: false, published: false, inputs: [], createdAt: now, finishedAt: now,
  outputs: [{ id: `${id}-0`, kind, url: `http://fixtures.test/${file}`, ...(kind === 'image' ? { thumbUrl: `http://fixtures.test/${file}` } : {}), ...extra }],
});

const cases = [
  { name: 'video 9:16', page: '/app/video', gen: gen('g916', 'video.create', 'video', 'v916.mp4'), ratio: 9 / 16 },
  { name: 'video 1:1', page: '/app/video', gen: gen('g11', 'video.create', 'video', 'v11.mp4'), ratio: 1 },
  { name: 'video 16:9', page: '/app/video', gen: gen('g169', 'video.create', 'video', 'v169.mp4'), ratio: 16 / 9 },
  { name: 'image 9:16', page: '/app/image', gen: gen('i916', 'image.create', 'image', 'i916.webp'), ratio: 9 / 16 },
  { name: 'image 1:1', page: '/app/image', gen: gen('i11', 'image.create', 'image', 'i11.webp'), ratio: 1 },
  // stored size wrong on purpose: the file's own size wins
  { name: 'image 16:9 (wrong stored size)', page: '/app/image', gen: gen('i169', 'image.create', 'image', 'i169.webp', { width: 1024, height: 1024 }), ratio: 16 / 9 },
];

async function setup(page: Page, g: ReturnType<typeof gen>) {
  await page.request.post('/api/auth/demo', { data: { as: 'pro' } });
  await page.route('http://fixtures.test/**', (route) => {
    const file = path.join(FIX, path.basename(new URL(route.request().url()).pathname));
    const type = file.endsWith('.mp4') ? 'video/mp4' : 'image/webp';
    return route.fulfill({ status: 200, body: fs.readFileSync(file), headers: { 'content-type': type, 'accept-ranges': 'none' } });
  });
  await page.route(/\/api\/generations(\?.*)?$/, (route) =>
    route.request().method() === 'GET' ? route.fulfill({ json: { items: [g], total: 1 } }) : route.continue(),
  );
}

for (const c of cases) {
  test(`lightbox keeps the shape: ${c.name}`, async ({ page }) => {
    await setup(page, c.gen);
    await page.goto(c.page);
    const tile = page.getByTestId('result-tile').first();
    await expect(tile).toBeVisible({ timeout: 30_000 });
    await tile.click();
    const box = page.getByTestId('media-viewer').locator('> div');
    await expect(page.getByTestId('lightbox')).toBeVisible();
    // the media box takes the file's own ratio …
    await expect.poll(async () => Number(await box.getAttribute('data-ratio')), { timeout: 15_000 }).toBeCloseTo(c.ratio, 2);
    await expect.poll(async () => {
      const b = await box.boundingBox();
      return b ? b.width / b.height : 0;
    }).toBeCloseTo(c.ratio, 1);
    // … and fits inside the screen (contain: nothing cut off)
    const b = (await box.boundingBox())!;
    const vp = page.viewportSize()!;
    expect(b.x).toBeGreaterThanOrEqual(0);
    expect(b.y).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width).toBeLessThanOrEqual(vp.width + 1);
    expect(b.y + b.height).toBeLessThanOrEqual(vp.height + 1);
    expect(Math.max(b.width, b.height)).toBeGreaterThan(Math.min(vp.width, vp.height) * 0.5); // big, not a thumbnail

    if (c.gen.outputs[0].kind === 'video') {
      const v = page.getByTestId('video-player-media');
      expect(await v.evaluate((el: HTMLVideoElement) => el.loop)).toBe(true);
      await expect(page.getByTestId('video-player-seek')).toBeVisible();
      await expect(page.getByTestId('video-player-mute')).toBeVisible();
      await expect(page.getByTestId('video-player-fullscreen')).toBeVisible();
      // plays (autoplay), then pause / play from the bar
      await expect.poll(() => v.evaluate((el: HTMLVideoElement) => !el.paused), { timeout: 10_000 }).toBe(true);
      await page.getByTestId('video-player-toggle').click();
      await expect.poll(() => v.evaluate((el: HTMLVideoElement) => el.paused)).toBe(true);
      await page.getByTestId('video-player-toggle').click();
      await expect.poll(() => v.evaluate((el: HTMLVideoElement) => !el.paused)).toBe(true);
      // sound toggle
      const before = await v.evaluate((el: HTMLVideoElement) => el.muted);
      await page.getByTestId('video-player-mute').click();
      expect(await v.evaluate((el: HTMLVideoElement) => el.muted)).toBe(!before);
      // the picture shows video frames, not a still: time moves
      const t0 = await v.evaluate((el: HTMLVideoElement) => el.currentTime);
      await page.waitForTimeout(600);
      expect(await v.evaluate((el: HTMLVideoElement) => el.currentTime)).not.toBe(t0);
    }
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('lightbox')).toBeHidden();
  });
}
