/* VINOM service worker — keeps static files, fonts and images on the device so pages come back instantly.
 *
 * Two caches, both capped together at ~300 MB (oldest entries leave first):
 *  - vinom-media-v1   : hashed app files (/_next/static), fonts, brand art, public showcase images.
 *  - vinom-private-v1 : the signed-in person's own images. Signed URLs change on every API call, so the cache
 *                       key is the file path WITHOUT the token. Emptied on sign-out (message 'signed-out').
 *  - vinom-video-v1   : public showcase clips (site-media), capped on their own at ~120 MB / 12 MB a clip. The
 *                       browser plays them with Range requests: the first play streams from the network as usual
 *                       and, on a fast connection without data saver, the whole clip is then stored once; later
 *                       plays (this page or another) are answered from the device, range by range.
 *  - vinom-pages-v2  : the last copy of each PUBLIC page (home, pricing, models, …), at most 40. Pages always come
 *                       from the network first; the copy is used only when there is no network, or when the CDN
 *                       answers "busy" (429/502/503/504) — then the visitor sees the page instead of a blank screen.
 *                       Signed-in pages (studio, admin, settings, login…) are never stored. With no copy at all,
 *                       a tiny page says the site is busy and retries by itself.
 * Never touched: /api, anything that is not a GET, and private (signed) video/audio.
 */
const MEDIA = 'vinom-media-v1';
const PRIV = 'vinom-private-v1';
const VIDEO = 'vinom-video-v1';
const PAGES = 'vinom-pages-v2'; // v2: v1 could hold a stale copy of "/" from the CDN (Dec 2026); dropped on activate
const KEEP = [MEDIA, PRIV, VIDEO, PAGES];
const PAGES_MAX = 40;
// pages that depend on who is signed in: never stored, never served from the device
const PRIVATE_PAGE = /^\/(?:(?:ar|en)\/)?(app|admin|explore|u|login|signup|onboarding|verify-email|reset-password|forgot-password|dev)(\/|$)/;
const CAP = 300 * 1024 * 1024;
const VIDEO_CAP = 120 * 1024 * 1024;
const VIDEO_ITEM_MAX = 12 * 1024 * 1024;
const ITEM_MAX = 25 * 1024 * 1024;
const STORAGE = 'https://jbtlawklmzmdbatrnxlw.supabase.co';
// site files moved to another host (R2 public domain): registered as /sw.js?media=<origin>, files under /site-media/…
const MEDIA_ORIGIN = (() => { try { const m = new URL(self.location.href).searchParams.get('media'); return m ? new URL(m).origin : ''; } catch (e) { return ''; } })();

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
  // A page of ours always names its build (proxy.ts x-vinom-build). A 200 HTML page without it is a stale or foreign copy
  // the CDN kept (in Dec 2026 "/" served an old site's HTML whose scripts were gone = blank page): ask again, past the CDN.
  if (res.status === 200 && !res.headers.get('x-vinom-build') && /text\/html/.test(res.headers.get('content-type') || '')) {
    try {
      const fresh = new URL(req.url);
      fresh.searchParams.set('_fresh', String(Date.now()));
      const again = await fetch(fresh.toString(), { cache: 'no-store', credentials: 'same-origin', redirect: 'follow' });
      if (again.ok && again.headers.get('x-vinom-build')) return again;
    } catch (err) { /* keep the first answer */ }
  }
  if (res.status === 429 || res.status === 502 || res.status === 503 || res.status === 504) {
    const copy = isPublic && (await (await caches.open(PAGES)).match(key));
    return copy || busyPage(url, false);
  }
  const cc = res.headers.get('cache-control') || '';
  // only the shared, cacheable version of a public page (never one made for a signed-in person)
  if (isPublic && res.status === 200 && res.type === 'basic' && res.headers.get('x-vinom-build') && /s-maxage|public/.test(cc) && !/private|no-store/.test(cc)) {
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
  if (req.destination === 'video' || req.destination === 'audio' || req.destination === 'document') return null; // clips: serveVideo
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

/** A public showcase clip (site-media bucket), keyed by its path. */
function videoKey(req) {
  if (req.method !== 'GET') return null;
  const u = new URL(req.url);
  const site = (u.origin === STORAGE && u.pathname.startsWith('/storage/v1/object/public/site-media/')) || (MEDIA_ORIGIN && u.origin === MEDIA_ORIGIN && u.pathname.startsWith('/site-media/'));
  if (!site) return null;
  return /\.(mp4|webm|mov)$/i.test(u.pathname) ? u.origin + u.pathname : null;
}

self.addEventListener('fetch', (e) => {
  if (e.request.mode === 'navigate' && e.request.method === 'GET' && new URL(e.request.url).origin === self.location.origin) { e.respondWith(serveNavigation(e)); return; }
  const vk = videoKey(e.request);
  if (vk) { e.respondWith(serveVideo(e, vk)); return; }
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
    for (const name of [MEDIA, PRIV]) { // clips have their own cap (trimVideo)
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

/** Answers a clip from the device when it is stored (the asked range as a 206), else from the network, then stores it. */
async function serveVideo(e, key) {
  const cache = await caches.open(VIDEO);
  const hit = await cache.match(key);
  if (hit) {
    const body = await hit.blob();
    const type = hit.headers.get('content-type') || 'video/mp4';
    const range = /bytes=(\d*)-(\d*)/.exec(e.request.headers.get('range') || '');
    if (!range) return new Response(body, { status: 200, headers: { 'Content-Type': type, 'Content-Length': String(body.size), 'Accept-Ranges': 'bytes' } });
    let start = range[1] ? Number(range[1]) : NaN;
    let end = range[2] ? Number(range[2]) : body.size - 1;
    if (Number.isNaN(start)) { start = Math.max(0, body.size - end); end = body.size - 1; } // "bytes=-N": the last N bytes
    end = Math.min(end, body.size - 1);
    if (start > end || start >= body.size) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${body.size}` } });
    return new Response(body.slice(start, end + 1), {
      status: 206,
      headers: { 'Content-Type': type, 'Content-Length': String(end - start + 1), 'Content-Range': `bytes ${start}-${end}/${body.size}`, 'Accept-Ranges': 'bytes' },
    });
  }
  e.waitUntil(storeVideo(key, cache).catch(() => {}));
  return fetch(e.request);
}

const storing = new Set();
async function storeVideo(key, cache) {
  const c = self.navigator && self.navigator.connection;
  if (c && (c.saveData || (c.effectiveType && c.effectiveType !== '4g'))) return; // phones on data saver / slow links: never twice
  if (storing.has(key)) return;
  storing.add(key);
  try {
    // only clips small enough to keep (the size is known before the body is read)
    const head = await fetch(key, { method: 'HEAD', mode: 'cors', credentials: 'omit' });
    const size = Number(head.headers.get('content-length') || 0);
    if (!head.ok || !size || size > VIDEO_ITEM_MAX) return;
    const res = await fetch(key, { mode: 'cors', credentials: 'omit' });
    if (res.status !== 200) return;
    const body = await res.blob();
    if (body.size > VIDEO_ITEM_MAX) return;
    const h = new Headers({ 'Content-Type': res.headers.get('content-type') || 'video/mp4', 'x-sw-at': String(Date.now()), 'x-sw-size': String(body.size) });
    await cache.put(key, new Response(body, { status: 200, headers: h }));
    trimVideo();
  } finally {
    storing.delete(key);
  }
}

let trimVideoTimer = 0;
/** Keep the clip cache under VIDEO_CAP: the oldest clips leave first. */
function trimVideo() {
  clearTimeout(trimVideoTimer);
  trimVideoTimer = setTimeout(async () => {
    const c = await caches.open(VIDEO);
    const all = [];
    let total = 0;
    for (const req of await c.keys()) {
      const res = await c.match(req);
      const size = Number(res && res.headers.get('x-sw-size')) || 0;
      all.push({ req, size, at: Number(res && res.headers.get('x-sw-at')) || 0 });
      total += size;
    }
    if (total <= VIDEO_CAP) return;
    all.sort((a, b) => a.at - b.at);
    for (const it of all) {
      if (total <= VIDEO_CAP * 0.9) break;
      await c.delete(it.req);
      total -= it.size;
    }
  }, 3000);
}
