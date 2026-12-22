/* VINOM service worker — keeps static files, fonts and images on the device so pages come back instantly.
 *
 * Two caches, both capped together at ~300 MB (oldest entries leave first):
 *  - vinom-media-v1   : hashed app files (/_next/static), fonts, brand art, public showcase images.
 *  - vinom-private-v1 : the signed-in person's own images. Signed URLs change on every API call, so the cache
 *                       key is the file path WITHOUT the token. Emptied on sign-out (message 'signed-out').
 *  - vinom-pages-v1   : the last copy of each PUBLIC page that the server marks as shared (cacheable), at most 40.
 *                       Pages always come from the network first; the copy is used only when there is no network,
 *                       or when the CDN answers "busy" (429/502/503/504). Signed-in pages are never stored. With no
 *                       copy at all, a tiny page says the site is busy and retries by itself (never a blank screen).
 * Never touched: /api, anything that is not a GET, and video/audio (they stream with Range requests
 * and are served by the browser's own HTTP cache, which keeps public media for a year).
 */
const MEDIA = 'vinom-media-v1';
const PRIV = 'vinom-private-v1';
const PAGES = 'vinom-pages-v1';
const KEEP = [MEDIA, PRIV, PAGES];
const PAGES_MAX = 40;
// pages that depend on who is signed in: never stored, never served from the device
const PRIVATE_PAGE = /^\/(?:(?:ar|en)\/)?(app|admin|explore|u|login|signup|onboarding|verify-email|reset-password|forgot-password|dev)(\/|$)/;
const CAP = 300 * 1024 * 1024;
const ITEM_MAX = 25 * 1024 * 1024;
const STORAGE = 'https://jbtlawklmzmdbatrnxlw.supabase.co';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('vinom-') && !KEEP.includes(k)) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'signed-out') e.waitUntil(caches.delete(PRIV));
});

/** Page loads: network first, always. The stored copy only when offline or the CDN is busy. */
async function serveNavigation(e) {
  const req = e.request;
  const url = new URL(req.url);
  const isPublic = !PRIVATE_PAGE.test(url.pathname);
  const key = url.origin + url.pathname; // the query (utm_…) does not change a public page
  let res;
  try {
    res = await fetch(req);
  } catch (err) {
    const copy = isPublic && (await (await caches.open(PAGES)).match(key));
    return copy || busyPage(url, true);
  }
  if (res.status === 429 || res.status === 502 || res.status === 503 || res.status === 504) {
    const copy = isPublic && (await (await caches.open(PAGES)).match(key));
    return copy || busyPage(url, false);
  }
  const cc = res.headers.get('cache-control') || '';
  // only the shared, cacheable version of a public page (never one made for a signed-in person)
  if (isPublic && res.status === 200 && res.type === 'basic' && /s-maxage|public/.test(cc) && !/private|no-store/.test(cc)) {
    const copy = res.clone();
    e.waitUntil((async () => {
      const c = await caches.open(PAGES);
      await c.put(key, copy);
      const keys = await c.keys();
      for (let i = 0; i < keys.length - PAGES_MAX; i++) await c.delete(keys[i]); // oldest first
    })().catch(() => {}));
  }
  return res;
}

/** No copy of the page on this device: a light page that retries by itself (never a blank screen). */
function busyPage(url, offline) {
  const ar = !/^\/en(\/|$)/.test(url.pathname);
  const t = ar
    ? { dir: 'rtl', lang: 'ar', h: offline ? 'ما في اتصال بالإنترنت' : 'الموقع مشغول لحظة', p: offline ? 'نعيد المحاولة أول ما يرجع الاتصال…' : 'نعيد المحاولة تلقائياً خلال ثوانٍ…', b: 'حاول الآن' }
    : { dir: 'ltr', lang: 'en', h: offline ? 'You are offline' : 'VINOM is busy for a moment', p: offline ? 'We will try again as soon as you are back online…' : 'Retrying automatically in a few seconds…', b: 'Try now' };
  const html = `<!doctype html><html lang="${t.lang}" dir="${t.dir}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>VINOM AI</title><style>html{background:#0B0A0F;color:#F6F3EC;font:16px/1.5 system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif}body{min-height:100vh;margin:0;display:grid;place-items:center;text-align:center;padding:24px}.m{width:56px;height:56px;border-radius:14px;background:#FF4A1C;margin:0 auto 20px;display:grid;place-items:center;color:#0B0A0F;font-weight:800;font-size:28px}h1{font-size:20px;margin:0 0 8px}p{opacity:.7;margin:0 0 20px}button{background:#FF4A1C;color:#0B0A0F;border:0;border-radius:999px;padding:10px 22px;font:inherit;font-weight:700}</style></head><body><main><div class="m">V</div><h1>${t.h}</h1><p>${t.p}</p><button onclick="location.reload()">${t.b}</button></main><script>(function(){var n=Number(sessionStorage.getItem('vinom_busy')||0);if(n<6){sessionStorage.setItem('vinom_busy',n+1);setTimeout(function(){location.reload()},(3000+Math.random()*3000)*(n+1))}addEventListener('online',function(){location.reload()})})()</script></body></html>`;
  return new Response(html, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Retry-After': '5' } });
}

/** Which cache (and key) a request belongs to, or null to leave it alone. */
function route(req) {
  if (req.method !== 'GET' || req.headers.has('range')) return null;
  if (req.destination === 'video' || req.destination === 'audio' || req.destination === 'document') return null;
  const u = new URL(req.url);
  if (u.origin === self.location.origin) {
    if (u.pathname.startsWith('/_next/static/')) return { cache: MEDIA, key: u.origin + u.pathname, fresh: true };
    if (/^\/(fonts|brand|lottie)\//.test(u.pathname)) return { cache: MEDIA, key: u.origin + u.pathname, fresh: false };
    return null;
  }
  if (u.origin !== STORAGE) return null;
  if (!/\.(avif|webp|png|jpe?g|gif|svg)$/i.test(u.pathname)) return null;
  if (u.pathname.startsWith('/storage/v1/object/public/')) return { cache: MEDIA, key: u.origin + u.pathname, fresh: true, cors: true };
  if (u.pathname.startsWith('/storage/v1/object/sign/')) return { cache: PRIV, key: u.origin + u.pathname, fresh: true, cors: true };
  return null;
}

self.addEventListener('fetch', (e) => {
  if (e.request.mode === 'navigate' && e.request.method === 'GET' && new URL(e.request.url).origin === self.location.origin) { e.respondWith(serveNavigation(e)); return; }
  const r = route(e.request);
  if (!r) return;
  e.respondWith(serve(e, r));
});

async function serve(e, r) {
  const cache = await caches.open(r.cache);
  const hit = await cache.match(r.key);
  if (hit && r.fresh) return hit; // hashed or immutable: never changes under the same path
  const net = fetchAndStore(e.request, r, cache);
  if (hit) { e.waitUntil(net.catch(() => {})); return hit; } // brand art: answer now, refresh behind
  try { return await net; } catch (err) { return hit || Promise.reject(err); }
}

async function fetchAndStore(req, r, cache) {
  // Storage images are fetched in CORS mode (the bucket answers with *) so the body is readable and its size known;
  // an opaque copy would cost the device ~7 MB of quota each.
  const res = r.cors ? await fetch(req.url, { mode: 'cors', credentials: 'omit' }) : await fetch(req);
  if (res.status === 200 && (res.type === 'basic' || res.type === 'cors')) {
    const size = Number(res.headers.get('content-length') || 0);
    if (size <= ITEM_MAX) {
      const copy = res.clone();
      (async () => {
        const body = await copy.blob();
        if (body.size > ITEM_MAX) return;
        const h = new Headers(copy.headers);
        h.set('x-sw-at', String(Date.now()));
        h.set('x-sw-size', String(body.size));
        await cache.put(r.key, new Response(body, { status: 200, statusText: 'OK', headers: h }));
        trim();
      })().catch(() => {});
    }
  }
  return res;
}

let trimTimer = 0;
/** Keep both caches together under CAP: the oldest entries are deleted first. */
function trim() {
  clearTimeout(trimTimer);
  trimTimer = setTimeout(async () => {
    const all = [];
    let total = 0;
    for (const name of KEEP) {
      const c = await caches.open(name);
      for (const req of await c.keys()) {
        const res = await c.match(req);
        const size = Number(res && res.headers.get('x-sw-size')) || 0;
        all.push({ c, req, size, at: Number(res && res.headers.get('x-sw-at')) || 0 });
        total += size;
      }
    }
    if (total <= CAP) return;
    all.sort((a, b) => a.at - b.at);
    for (const it of all) {
      if (total <= CAP * 0.9) break;
      await it.c.delete(it.req);
      total -= it.size;
    }
  }, 3000);
}
