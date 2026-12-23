// @vitest-environment node
import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

/**
 * public/sw.js, page loads only: always from the network; the stored copy of a PUBLIC page only when offline or
 * when the CDN answers "busy" (429/5xx); signed-in pages are never stored; no copy at all = a light busy page
 * (never a blank screen).
 */
const SRC = fs.readFileSync(path.join(process.cwd(), 'public/sw.js'), 'utf8');
const ORIGIN = 'https://vinomai.com';

type Handler = (e: unknown) => void;
class MemCache {
  map = new Map<string, Response>();
  async match(k: string | Request) { const r = this.map.get(typeof k === 'string' ? k : k.url); return r ? r.clone() : undefined; }
  async put(k: string | Request, r: Response) { this.map.set(typeof k === 'string' ? k : k.url, r); }
  async delete(k: string | Request) { return this.map.delete(typeof k === 'string' ? k : k.url); }
  async keys() { return [...this.map.keys()].map((u) => new Request(u)); }
}

function load(net: (req: Request) => Promise<Response>) {
  const stores = new Map<string, MemCache>();
  const caches = {
    open: async (n: string) => { if (!stores.has(n)) stores.set(n, new MemCache()); return stores.get(n)!; },
    keys: async () => [...stores.keys()],
    delete: async (n: string) => stores.delete(n),
    match: async () => undefined,
  };
  const handlers: Record<string, Handler[]> = {};
  const self = {
    location: new URL(`${ORIGIN}/sw.js`),
    addEventListener: (t: string, h: Handler) => { (handlers[t] ??= []).push(h); },
    skipWaiting: () => {}, clients: { claim: async () => {} }, navigator: {},
  };
  new Function('self', 'caches', 'fetch', SRC)(self, caches, net);
  const go = async (url: string) => {
    let res: Promise<Response> | undefined;
    const waits: Promise<unknown>[] = [];
    const req = new Request(url);
    Object.defineProperty(req, 'mode', { value: 'navigate' });
    handlers.fetch[0]({ request: req, respondWith: (p: Promise<Response>) => { res = p; }, waitUntil: (p: Promise<unknown>) => waits.push(p) });
    const r = await res!;
    await Promise.all(waits);
    return r;
  };
  return { go, pages: () => stores.get('vinom-pages-v2') };
}

const page = (body: string, cc = 'public, s-maxage=300, stale-while-revalidate=86400', status = 200, build: string | null = 'abc123') => {
  const r = new Response(body, { status, headers: { 'content-type': 'text/html', 'cache-control': cc, ...(build ? { 'x-vinom-build': build } : {}) } });
  Object.defineProperty(r, 'type', { value: 'basic' });
  return r;
};

describe('sw.js page loads', () => {
  let online: boolean; let status: number; let body: string; let cc: string; let calls: number;
  const net = async () => { calls++; if (!online) throw new TypeError('Failed to fetch'); return page(body, cc, status); };
  beforeEach(() => { online = true; status = 200; body = 'v1'; cc = 'public, s-maxage=300, stale-while-revalidate=86400'; calls = 0; });

  it('always asks the network first, so a new version reaches the visitor at once', async () => {
    const sw = load(net);
    expect(await (await sw.go(`${ORIGIN}/ar`)).text()).toBe('v1');
    body = 'v2';
    expect(await (await sw.go(`${ORIGIN}/ar`)).text()).toBe('v2');
    expect(calls).toBe(2);
  });

  it('offline: the last copy of a public page (the query does not matter)', async () => {
    const sw = load(net);
    await sw.go(`${ORIGIN}/ar/pricing`);
    online = false;
    const r = await sw.go(`${ORIGIN}/ar/pricing?utm_source=tiktok`);
    expect(r.status).toBe(200);
    expect(await r.text()).toBe('v1');
  });

  it('CDN busy (429/503): the stored copy instead of an error page', async () => {
    const sw = load(net);
    await sw.go(`${ORIGIN}/en`);
    for (const s of [429, 502, 503, 504]) {
      status = s; body = 'Too Many Requests';
      const r = await sw.go(`${ORIGIN}/en`);
      expect(await r.text()).toBe('v1');
    }
  });

  it('no copy and busy/offline: a light page that retries by itself, in the page language', async () => {
    const sw = load(net);
    status = 429;
    const r = await sw.go(`${ORIGIN}/ar/models`);
    expect(r.status).toBe(503);
    expect(r.headers.get('cache-control')).toBe('no-store');
    const html = await r.text();
    expect(html).toContain('dir="rtl"');
    expect(html).toContain('location.reload()');
    expect(html.length).toBeLessThan(3000);
    online = false;
    expect(await (await sw.go(`${ORIGIN}/en/pricing`)).text()).toContain('offline');
  });

  it('signed-in pages are never stored or served from the device', async () => {
    const sw = load(net);
    for (const p of ['/ar/app', '/en/app/image', '/admin', '/ar/login', '/en/explore', '/ar/u/layla.creates']) await sw.go(`${ORIGIN}${p}`);
    expect(sw.pages()?.map.size ?? 0).toBe(0);
    online = false;
    const r = await sw.go(`${ORIGIN}/ar/app`);
    expect(r.status).toBe(503);
  });

  it('a page made for one person (private / no-store) is not stored', async () => {
    const sw = load(net);
    cc = 'private, no-cache, no-store';
    await sw.go(`${ORIGIN}/ar/pricing`);
    expect(sw.pages()?.map.size ?? 0).toBe(0);
  });

  it('a stale or foreign HTML copy from the CDN (no x-vinom-build) is fetched again past the CDN, and never stored', async () => {
    const asked: string[] = [];
    const sw = load(async (req) => {
      const url = typeof req === 'string' ? req : req.url;
      asked.push(url);
      // the CDN still holds an old site's "/" (its scripts are gone); a fresh request reaches our server
      return new URL(url).searchParams.has('_fresh') ? page('ours') : page('<script src="/assets/index-old.js">', 'public, s-maxage=2592000, max-age=0', 200, null);
    });
    const r = await sw.go(`${ORIGIN}/`);
    expect(await r.text()).toBe('ours');
    expect(asked).toHaveLength(2);
    expect(asked[1]).toContain('_fresh=');
    expect(sw.pages()?.map.size ?? 0).toBe(0);
  });

  it('keeps at most 40 pages', async () => {
    const sw = load(net);
    for (let i = 0; i < 45; i++) await sw.go(`${ORIGIN}/ar/blog/post-${i}`);
    expect(sw.pages()!.map.size).toBe(40);
    expect(sw.pages()!.map.has(`${ORIGIN}/ar/blog/post-44`)).toBe(true);
    expect(sw.pages()!.map.has(`${ORIGIN}/ar/blog/post-0`)).toBe(false);
  });
});
