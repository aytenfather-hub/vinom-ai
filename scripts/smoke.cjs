/**
 * Quick route smoke test against the running dev server.
 *   NODE_PATH=$(npm root -g) node scripts/smoke.cjs [--as pro|free|admin|none] [--out DIR] /route1 /ar/route2 ...
 * For each route, desktop (1440) + mobile (390): HTTP status, horizontal overflow (px), console errors; saves JPEG screenshots to --out.
 */
const { chromium } = require('playwright');
const base = process.env.BASE_URL || 'http://localhost:3000';
const args = process.argv.slice(2);
let as = 'pro', out = process.env.SMOKE_OUT || '/tmp/vinom-smoke';
const routes = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--as') as = args[++i];
  else if (args[i] === '--out') out = args[++i];
  else routes.push(args[i]);
}
require('fs').mkdirSync(out, { recursive: true });
(async () => {
  const fs = require('fs');
  const exe = ['/opt/pw-browsers/chromium'].find((x) => { try { return fs.existsSync(x); } catch { return false; } });
  const b = await chromium.launch(exe ? { executablePath: exe } : {});
  for (const mobile of [false, true]) {
    const ctx = await b.newContext(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
    const p = await ctx.newPage();
    const errs = [];
    p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(`[${m.type()}] ` + m.text().slice(0, 300)); });
    p.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message.slice(0, 300)));
    if (as !== 'none') await p.request.post(base + '/api/auth/demo', { data: { as } });
    for (const r of routes) {
      errs.length = 0;
      let status = 'ERR';
      try { const res = await p.goto(base + r, { waitUntil: 'networkidle', timeout: 60000 }); status = res ? res.status() : 'none'; } catch (e) { status = 'ERR ' + e.message.slice(0, 80); }
      await p.waitForTimeout(700);
      const ow = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth).catch(() => -1);
      const name = (r.replace(/[/?=&]/g, '_') || 'root') + (mobile ? '_m' : '_d');
      await p.screenshot({ path: `${out}/${name}.jpg`, quality: 60, type: 'jpeg' }).catch(() => {});
      console.log(mobile ? 'M' : 'D', r, status, 'overflow', ow, errs.filter((e) => !e.includes('Download the React DevTools')).length ? JSON.stringify(errs) : 'ok');
    }
    await ctx.close();
  }
  await b.close();
})();
