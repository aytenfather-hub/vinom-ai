import { fail, latency, ok, readJson, withUser } from '@/lib/server/http';
import { locOf, scrapeProduct } from '@/lib/server/mstudio';
import { isRealData } from '@/lib/env';
import { rateLimit } from '@/lib/server/rate-limit';
import { liveOrAdmin } from '@/lib/server/gen/characters-gate';
import { scrapeRealProduct } from '@/lib/server/gen/mstudio-real';

/**
 * POST { url, locale } → { product }.
 * Real: reads the public page (SSRF-guarded), Claude Haiku writes name + selling points, up to 3 product photos
 * are copied into the caller's library (`product.assetIds`). Demo: deterministic sample data from the URL.
 */
export const POST = withUser(async (user, req) => {
  const body = await readJson<{ url?: unknown; locale?: unknown }>(req);
  const url = typeof body.url === 'string' ? body.url.trim().slice(0, 2048) : '';
  if (!url) return fail(400, 'invalid_url', 'URL required');
  if (isRealData()) {
    if (!(await liveOrAdmin('mstudio.live', user))) return fail(503, 'coming_soon', 'Coming soon');
    if (!(await rateLimit('scrape:user', user.id))) return fail(429, 'rate_limited', 'Too many requests. Wait a moment.');
    const r = await scrapeRealProduct(user.id, url, locOf(body.locale));
    return r.ok ? ok({ product: r.product }) : fail(r.status, r.code, r.message);
  }
  await latency(1400, 2200);
  const product = scrapeProduct(url, locOf(body.locale));
  if (!product) return fail(400, 'invalid_url', 'That does not look like a product URL');
  return ok({ product, demo: true });
}, { real: true });
