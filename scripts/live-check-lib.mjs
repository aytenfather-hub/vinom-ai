/**
 * Rules for the post-deploy check (scripts/check-live.mjs). Pure functions, so tests/unit/live-check.test.ts covers them.
 *
 * Why: in December 2026 the Hostinger CDN kept "/" for 30 days (s-maxage=2592000) from the site vinomai.com pointed at
 * before; that HTML asked for files that no longer exist, so visitors saw a blank page. These rules catch that class of
 * problem on every page: an HTML page kept too long, a redirect that can be stored, a page from another build, or a
 * JS/CSS file the page needs that does not load.
 */

/** The longest any HTML page may live in a shared cache (the CDN), in seconds. */
export const MAX_HTML_SMAXAGE = 300;

/** Numbers in a Cache-Control header: { 's-maxage': 300, 'max-age': 0, 'stale-while-revalidate': 86100, 'no-store': true } */
export function parseCacheControl(value) {
  const out = {};
  for (const part of String(value ?? '').toLowerCase().split(',')) {
    const [k, v] = part.trim().split('=');
    if (!k) continue;
    out[k] = v === undefined ? true : Number(v);
  }
  return out;
}

/**
 * Problems with one response, as short English lines (empty = fine).
 * h: a headers getter (name → value | null). build: the commit the live site reports (/api/version), or null.
 */
export function responseProblems({ url, status, headers: h, isHtml, build }) {
  const out = [];
  const cc = parseCacheControl(h('cache-control'));
  const shared = typeof cc['s-maxage'] === 'number' ? cc['s-maxage'] : !cc.private && !cc['no-store'] && cc.public && typeof cc['max-age'] === 'number' ? cc['max-age'] : 0;
  if (status >= 300 && status < 400) {
    if (!cc['no-store'] && !cc.private && shared > 0) out.push(`${url}: redirect ${status} can be stored by the CDN (cache-control: ${h('cache-control')})`);
    if (/^\/(?:\?|$)/.test(new URL(url).pathname + new URL(url).search) && !/accept-language/i.test(h('vary') ?? '')) out.push(`${url}: the language redirect does not say Vary: Accept-Language`);
    return out;
  }
  if (!isHtml) return out;
  if (shared > MAX_HTML_SMAXAGE) out.push(`${url}: HTML kept by the CDN for ${shared}s (max ${MAX_HTML_SMAXAGE}s)`);
  const pageBuild = h('x-vinom-build');
  if (!pageBuild) out.push(`${url}: HTML without x-vinom-build (an old or foreign page: cdn ${h('x-hcdn-cache-status') ?? '?'}, age ${h('age') ?? '?'})`);
  else if (build && pageBuild !== build && pageBuild !== 'dev') out.push(`${url}: HTML from build ${pageBuild}, live is ${build} (cdn ${h('x-hcdn-cache-status') ?? '?'}, age ${h('age') ?? '?'})`);
  return out;
}

/** The app's own JS and CSS files a page asks for (/_next/static/…), as absolute URLs, once each. */
export function pageAssets(html, base) {
  const found = new Set();
  const re = /(?:src|href)=["']([^"']*\/_next\/static\/[^"']+\.(?:js|css)(?:\?[^"']*)?)["']/g;
  let m;
  while ((m = re.exec(html))) found.add(new URL(m[1].replace(/&amp;/g, '&'), base).toString());
  // the flight data names more chunks ("static/chunks/…js") the page loads right away
  const re2 = /\\?["'](\/_next\/static\/chunks\/[A-Za-z0-9_.~\-/]+\.js)\\?["']/g;
  while ((m = re2.exec(html))) found.add(new URL(m[1], base).toString());
  return [...found];
}

/** Old-site markers: HTML that is not this app (a Vite/Horizons build asks for /assets/index-*.js). */
export function foreignHtml(html) {
  return /\/assets\/index-[A-Za-z0-9_-]+\.js/.test(html) && !/\/_next\/static\//.test(html);
}
