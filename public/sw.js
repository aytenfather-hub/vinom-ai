/* VINOM service worker — keeps static files, fonts and images on the device so pages come back instantly.
 *
 * Two caches, both capped together at ~300 MB (oldest entries leave first):
 *  - vinom-media-v1   : hashed app files (/_next/static), fonts, brand art, public showcase images.
 *  - vinom-private-v1 : the signed-in person's own images. Signed URLs change on every API call, so the cache
 *                       key is the file path WITHOUT the token. Emptied on sign-out (message 'signed-out').
 * Never touched: page HTML, /api, anything that is not a GET, and video/audio (they stream with Range requests
 * and are served by the browser's own HTTP cache, which keeps public media for a year).
 */
const MEDIA = 'vinom-media-v1';
const PRIV = 'vinom-private-v1';
const KEEP = [MEDIA, PRIV];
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
