#!/usr/bin/env node
/**
 * Post-deploy check of the live site: every page in the sitemap plus the entry pages, and every JS/CSS file they ask
 * for. Fails (exit 1) on: a page that does not answer, a redirect the CDN may store, HTML kept longer than 5 minutes
 * or from another build, an old site's HTML, or an app file that does not return 200.
 *
 *   node scripts/check-live.mjs [origin] [--json out.json]
 *
 * Run it after EVERY deploy, after the CDN cache is cleared (see CLAUDE.md "After every deploy"). Polite to the CDN:
 * a few requests at a time, with a pause between them.
 */
import fs from 'node:fs';
import { foreignHtml, pageAssets, responseProblems } from './live-check-lib.mjs';

const args = process.argv.slice(2);
const origin = (args.find((a) => /^https?:\/\//.test(a)) ?? 'https://vinomai.com').replace(/\/$/, '');
const jsonOut = args.includes('--json') ? args[args.indexOf('--json') + 1] : null;
const ENTRY = ['/', '/en', '/ar', '/en/pricing', '/ar/pricing', '/en/login', '/ar/login', '/en/signup', '/ar/signup', '/en/app', '/ar/app'];
const LANGS = ['ar', 'en-US,en;q=0.9'];
const PARALLEL = 3;
const PAUSE_MS = 150;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(url, init = {}) {
  for (let i = 0; i < 4; i++) {
    const res = await fetch(url, { redirect: 'manual', headers: { 'user-agent': 'vinom-live-check/1', ...(init.headers ?? {}) }, method: init.method ?? 'GET' });
    if (res.status !== 429) return res;
    await sleep(1500 * (i + 1)); // the CDN is busy: wait and ask again
  }
  return fetch(url, { redirect: 'manual', method: init.method ?? 'GET' });
}

async function pool(items, fn) {
  const out = [];
  let i = 0;
  await Promise.all(Array.from({ length: PARALLEL }, async () => {
    while (i < items.length) {
      const item = items[i++];
      out.push(await fn(item));
      await sleep(PAUSE_MS);
    }
  }));
  return out;
}

const problems = [];
const pages = [];
const build = await get(`${origin}/api/version`).then((r) => r.json()).then((j) => j.commit ?? null).catch(() => null);

const sitemap = await get(`${origin}/sitemap.xml`).then((r) => r.text()).catch(() => '');
const fromSitemap = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
const paths = [...new Set([...ENTRY, ...fromSitemap])];
const assets = new Map(); // url → first page that asked for it

/** Follow a page's redirects (each hop checked), then check the HTML. */
async function checkPage(path, lang) {
  let url = `${origin}${path}`;
  const hops = [];
  for (let hop = 0; hop < 6; hop++) {
    const res = await get(url, { headers: lang ? { 'accept-language': lang } : {} });
    const h = (n) => res.headers.get(n);
    const isHtml = /text\/html/.test(h('content-type') ?? '');
    hops.push({ url, status: res.status, cacheControl: h('cache-control'), vary: h('vary'), cdn: h('x-hcdn-cache-status'), age: h('age'), build: h('x-vinom-build'), location: h('location') });
    problems.push(...responseProblems({ url, status: res.status, headers: h, isHtml, build }));
    if (res.status >= 300 && res.status < 400 && h('location')) { url = new URL(h('location'), url).toString(); continue; }
    if (res.status !== 200) { problems.push(`${url}: status ${res.status}`); break; }
    if (isHtml) {
      const html = await res.text();
      if (foreignHtml(html)) problems.push(`${url}: an old site's HTML (asks for /assets/index-*.js)`);
      for (const a of pageAssets(html, url)) if (!assets.has(a)) assets.set(a, url);
    }
    break;
  }
  pages.push({ path, lang: lang ?? null, hops });
}

await checkPage('/', null);
for (const l of LANGS) await checkPage('/', l);
await pool(paths.filter((p) => p !== '/'), (p) => checkPage(p, null));

const files = await pool([...assets.keys()], async (a) => {
  const res = await get(a, { method: 'GET' });
  if (res.status !== 200) problems.push(`${a}: ${res.status} (needed by ${assets.get(a)})`);
  return { url: a, status: res.status };
});

const summary = { origin, build, pages: pages.length, files: files.length, problems: [...new Set(problems)] };
if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify({ ...summary, detail: pages, assets: files }, null, 2));
console.log(`checked ${summary.pages} page loads and ${summary.files} JS/CSS files on ${origin} (build ${build ?? '?'})`);
const root = pages.filter((p) => p.path === '/').map((p) => `  / [${p.lang ?? 'no language'}] → ${p.hops.map((x) => `${x.status}${x.location ? ` ${x.location}` : ''} (cc: ${x.cacheControl ?? '-'}; vary: ${x.vary ?? '-'}; cdn: ${x.cdn ?? '-'})`).join(' → ')}`);
console.log(root.join('\n'));
if (summary.problems.length) {
  console.log(`\n${summary.problems.length} problem(s):`);
  for (const p of summary.problems) console.log(`  ✗ ${p}`);
  process.exit(1);
}
console.log('✓ no problems');
