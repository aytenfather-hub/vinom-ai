import { fail, ok, readJson, withUser } from '@/lib/server/http';
import { isRealData } from '@/lib/env';
import { adOn, startAd } from '@/lib/server/ads/product-ad';

type Ctx = { params: Promise<{ id: string }> };

/**
 * POST { confirmQuote } — «شغّل»: the price the user saw must equal the server's price now, else 409 price_changed { quote }.
 * Errors: 402 insufficient_credits { needed, balance }, 409 already_started, 429 ads_limit (2 at a time).
 */
export const POST = withUser<Ctx>(async (user, req, ctx) => {
  if (!isRealData() || !(await adOn(user))) return fail(503, 'coming_soon', 'Coming soon');
  const r = await startAd(user, (await ctx.params).id, await readJson(req));
  if (r.ok) return ok({ ad: r.ad });
  return Response.json({ error: { code: r.code, message: r.message, ...(r.needed !== undefined ? { needed: r.needed, balance: r.balance } : {}), ...(r.quote !== undefined ? { quote: r.quote } : {}) } }, { status: r.status });
}, { real: true });
