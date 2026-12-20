import 'server-only';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { sniff } from '@/lib/server/media/sniff';

/**
 * Reading a public product page for the marketing studio (real mode).
 * SSRF guard: http(s) only, default ports only, every resolved address must be public, redirects are
 * followed by hand (max 3) and checked again, short timeout, capped body size. Nothing from the page is
 * trusted: images are kept only when their bytes are a real JPEG/PNG/WebP.
 */

const MAX_HTML = 1_500_000;
const MAX_IMAGE = 6 * 1024 * 1024;
const TIMEOUT_MS = 8_000;
const UA = 'Mozilla/5.0 (compatible; VinomBot/1.0; +https://vinomai.com)';

export class ScrapeError extends Error {
  constructor(public code: 'invalid_url' | 'blocked_url' | 'fetch_failed' | 'not_html' | 'too_large') { super(code); }
}

/** Private, loopback, link-local, CGNAT, multicast and reserved ranges (v4 and v6, incl. v4-mapped). */
export function isPrivateAddress(ip: string): boolean {
  const v = isIP(ip);
  if (v === 4) {
    const [a, b] = ip.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254)
      || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19)) || a >= 224;
  }
  if (v === 6) {
    const x = ip.toLowerCase();
    const mapped = x.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPrivateAddress(mapped[1]);
    return x === '::' || x === '::1' || x.startsWith('fc') || x.startsWith('fd') || x.startsWith('fe8') || x.startsWith('fe9') || x.startsWith('fea') || x.startsWith('feb') || x.startsWith('ff') || x.startsWith('64:ff9b');
  }
  return true;
}

/** A URL we may fetch: http(s), no credentials, default port, a public host name. */
export function parsePublicUrl(raw: string): URL {
  let u: URL;
  try { u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`); } catch { throw new ScrapeError('invalid_url'); }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new ScrapeError('invalid_url');
  if (u.username || u.password || (u.port && u.port !== '443' && u.port !== '80')) throw new ScrapeError('blocked_url');
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (!host.includes('.') || /(^|\.)(localhost|local|internal|lan|home|corp)$/i.test(host)) throw new ScrapeError('blocked_url');
  if (isIP(host) && isPrivateAddress(host)) throw new ScrapeError('blocked_url');
  return u;
}

async function assertPublicHost(u: URL) {
  const host = u.hostname.replace(/^\[|\]$/g, '');
  const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => []);
  if (!addrs.length) throw new ScrapeError('fetch_failed');
  if (addrs.some((a) => isPrivateAddress(a.address))) throw new ScrapeError('blocked_url');
}

/** Reads at most `max` bytes: pages are cut there (what we need is in <head>), anything else over it is refused. */
async function readCapped(res: Response, max: number, cut: boolean): Promise<Uint8Array> {
  const len = Number(res.headers.get('content-length') ?? 0);
  if (len > max && !cut) throw new ScrapeError('too_large');
  const reader = res.body?.getReader();
  if (!reader) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel().catch(() => {});
      if (!cut) throw new ScrapeError('too_large');
      chunks.push(value.subarray(0, value.byteLength - (size - max)));
      size = max;
      break;
    }
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.byteLength; }
  return out;
}

/** GET with the guard above on every hop. */
export async function safeFetch(raw: string, max: number, accept: string, cut = false): Promise<{ url: URL; res: Response; body: Uint8Array }> {
  let u = parsePublicUrl(raw);
  for (let hop = 0; hop < 4; hop++) {
    await assertPublicHost(u);
    const res = await fetch(u, { redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT_MS), headers: { 'user-agent': UA, accept, 'accept-language': 'ar,en;q=0.8' } }).catch(() => { throw new ScrapeError('fetch_failed'); });
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('location');
      if (!loc) throw new ScrapeError('fetch_failed');
      u = parsePublicUrl(new URL(loc, u).toString());
      continue;
    }
    if (!res.ok) throw new ScrapeError('fetch_failed');
    return { url: u, res, body: await readCapped(res, max, cut) };
  }
  throw new ScrapeError('fetch_failed');
}

const decode = (s: string) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/\s+/g, ' ').trim();

export interface PageFacts { url: string; host: string; title: string; description: string; price: string; currency: string; images: string[]; text: string }

/** Title, description, price and image URLs from a product page's HTML (meta tags, JSON-LD Product, <title>). */
export function parseProductHtml(html: string, pageUrl: string): PageFacts {
  const base = new URL(pageUrl);
  const meta = new Map<string, string[]>();
  for (const m of html.matchAll(/<meta\b[^>]*>/gi)) {
    const tag = m[0];
    const key = tag.match(/\b(?:property|name|itemprop)\s*=\s*["']([^"']+)["']/i)?.[1]?.toLowerCase();
    const content = tag.match(/\bcontent\s*=\s*"([^"]*)"/i)?.[1] ?? tag.match(/\bcontent\s*=\s*'([^']*)'/i)?.[1];
    if (key && content !== undefined) meta.set(key, [...(meta.get(key) ?? []), decode(content)]);
  }
  const first = (...keys: string[]) => keys.map((k) => meta.get(k)?.[0]).find((v) => v && v.trim()) ?? '';

  // JSON-LD Product (may sit in an array or an @graph)
  let ld: Record<string, unknown> | null = null;
  for (const m of html.matchAll(/<script[^>]+type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const j = JSON.parse(m[1].trim());
      const all: unknown[] = Array.isArray(j) ? j : Array.isArray(j?.['@graph']) ? j['@graph'] : [j];
      const p = all.find((x) => { const t = (x as { '@type'?: unknown })?.['@type']; return t === 'Product' || (Array.isArray(t) && t.includes('Product')); });
      if (p) { ld = p as Record<string, unknown>; break; }
    } catch { /* not JSON */ }
  }
  const ldStr = (v: unknown) => (typeof v === 'string' ? decode(v) : '');
  const offers = ld ? (Array.isArray(ld.offers) ? ld.offers[0] : ld.offers) as Record<string, unknown> | undefined : undefined;
  const ldImages = ld ? (Array.isArray(ld.image) ? ld.image : [ld.image]).map((x) => (typeof x === 'string' ? x : (x as { url?: string } | null)?.url)).filter((x): x is string => typeof x === 'string') : [];

  const title = ldStr(ld?.name) || first('og:title', 'twitter:title') || decode(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '');
  const description = ldStr(ld?.description) || first('og:description', 'description', 'twitter:description');
  const price = String(offers?.price ?? offers?.lowPrice ?? '') || first('product:price:amount', 'og:price:amount', 'price');
  const currency = String(offers?.priceCurrency ?? '') || first('product:price:currency', 'og:price:currency', 'pricecurrency');
  const raw = [...ldImages, ...(meta.get('og:image') ?? []), ...(meta.get('og:image:secure_url') ?? []), ...(meta.get('twitter:image') ?? [])];
  const images = [...new Set(raw.flatMap((s) => { try { const u = new URL(s, base); return u.protocol === 'https:' || u.protocol === 'http:' ? [u.toString()] : []; } catch { return []; } }))].slice(0, 6);
  const text = decode(html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ')).slice(0, 3000);
  return { url: base.toString(), host: base.hostname.replace(/^www\./, ''), title: title.slice(0, 200), description: description.slice(0, 1000), price: String(price).slice(0, 16), currency: String(currency).slice(0, 8).toUpperCase(), images, text };
}

export async function fetchProductPage(rawUrl: string): Promise<PageFacts> {
  const { url, res, body } = await safeFetch(rawUrl, MAX_HTML, 'text/html,application/xhtml+xml', true);
  const type = res.headers.get('content-type') ?? '';
  if (!/html|xml/i.test(type)) throw new ScrapeError('not_html');
  return parseProductHtml(new TextDecoder('utf-8').decode(body), url.toString());
}

/** One page image as a data URL, only if its bytes are a real still image. */
export async function fetchImageDataUrl(rawUrl: string): Promise<{ dataUrl: string; width: number; height: number } | null> {
  try {
    const { body } = await safeFetch(sizedImageUrl(rawUrl), MAX_IMAGE, 'image/webp,image/png,image/jpeg;q=0.9');
    const s = sniff(body);
    if (!s || s.kind !== 'image' || !/jpe?g|png|webp/.test(s.mime)) return null;
    if ((s.width ?? 0) < 200 || (s.height ?? 0) < 200) return null;
    return { dataUrl: `data:${s.mime};base64,${Buffer.from(body).toString('base64')}`, width: s.width ?? 0, height: s.height ?? 0 };
  } catch {
    return null;
  }
}

/** 1200×630-style link-preview cards (≈1.91:1) are usually a logo or banner, not the product. */
export const isShareCard = (w: number, h: number) => h > 0 && Math.abs(w / h - 1.905) < 0.06;

/** Shop CDNs serve originals that can be huge: ask Shopify-style CDNs for a 1600 px copy. */
export function sizedImageUrl(raw: string): string {
  try {
    const u = new URL(raw);
    if ((u.hostname === 'cdn.shopify.com' || u.pathname.includes('/cdn/shop/')) && !u.searchParams.has('width')) u.searchParams.set('width', '1600');
    return u.toString();
  } catch {
    return raw;
  }
}
