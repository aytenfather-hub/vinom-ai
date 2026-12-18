import { fail, latency, ok, readJson, withUser } from '@/lib/server/http';
import { locOf, scrapeProduct } from '@/lib/server/mstudio';

/** POST { url, locale } — mock product page scrape (Phase 1: deterministic demo data from the URL). */
export const POST = withUser(async (_user, req) => {
  const body = await readJson<{ url?: unknown; locale?: unknown }>(req);
  const url = typeof body.url === 'string' ? body.url.trim().slice(0, 2048) : '';
  if (!url) return fail(400, 'invalid_url', 'URL required');
  await latency(1400, 2200);
  const product = scrapeProduct(url, locOf(body.locale));
  if (!product) return fail(400, 'invalid_url', 'That does not look like a product URL');
  return ok({ product, demo: true });
});
