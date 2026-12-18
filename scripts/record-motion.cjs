/**
 * Records short clips of each signature motion from /dev/motion into docs/motion/*.webm.
 * Needs Playwright's ffmpeg: `npx playwright install ffmpeg` (or point PLAYWRIGHT_BROWSERS_PATH at a folder that has it).
 *   node scripts/record-motion.cjs   (server must be running on BASE_URL, default http://localhost:3000)
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const base = process.env.BASE_URL || 'http://localhost:3000';
const out = path.resolve('docs/motion');
const tmp = path.resolve('test-results/motion-raw');
fs.mkdirSync(out, { recursive: true });
fs.rmSync(tmp, { recursive: true, force: true });
const demos = [
  { id: 'logo', act: (p) => p.click('[data-testid=replay-logo]'), ms: 2200 },
  { id: 'generate', act: (p) => p.click('[data-testid=replay-generate]'), ms: 4500 },
  { id: 'credits', act: async (p) => { await p.click('[data-testid=motion-topup]'); await p.waitForTimeout(1200); await p.click('[data-testid=motion-spend]'); }, ms: 2600 },
  { id: 'reveal', act: (p) => p.click('[data-testid=replay-reveal]'), ms: 2200 },
  { id: 'masonry', act: async (p) => { const el = await p.$('[data-testid=motion-masonry] video, [data-testid=motion-masonry] figure'); if (el) await el.hover(); }, ms: 2500 },
  { id: 'cursor', act: async (p) => { const b = await (await p.$('[data-testid=motion-cursor]')).boundingBox(); for (let i = 0; i <= 20; i++) await p.mouse.move(b.x + (b.width * i) / 20, b.y + b.height / 2 + Math.sin(i / 3) * 40); }, ms: 800 },
  { id: 'tilt', act: async (p) => { const b = await (await p.$('[data-testid=motion-tilt]')).boundingBox(); for (let i = 0; i <= 20; i++) await p.mouse.move(b.x + (b.width * i) / 20, b.y + (b.height * (20 - i)) / 20); }, ms: 800 },
  { id: 'transition', act: (p) => p.click('[data-testid=replay-transition]'), ms: 1500 },
  { id: 'split', act: (p) => p.click('[data-testid=replay-split]'), ms: 2200 },
  { id: 'embers', act: async () => {}, ms: 3000 },
];
(async () => {
  const exe = ['/opt/pw-browsers/chromium'].find((x) => fs.existsSync(x));
  const b = await chromium.launch(exe ? { executablePath: exe } : {});
  for (const d of demos) {
    const ctx = await b.newContext({ viewport: { width: 900, height: 560 }, recordVideo: { dir: tmp, size: { width: 900, height: 560 } } });
    const p = await ctx.newPage();
    await p.goto(base + '/dev/motion', { waitUntil: 'networkidle' });
    const sec = await p.$(`[data-testid=motion-${d.id}]`);
    await sec.scrollIntoViewIfNeeded();
    await p.evaluate((id) => { const el = document.querySelector(`[data-testid=motion-${id}]`); window.scrollBy(0, el.getBoundingClientRect().top - 40); }, d.id);
    await p.waitForTimeout(400);
    await d.act(p);
    await p.waitForTimeout(d.ms);
    const v = p.video();
    await ctx.close();
    fs.copyFileSync(await v.path(), path.join(out, `${d.id}.webm`));
    console.log('recorded', d.id);
  }
  await b.close();
})();
