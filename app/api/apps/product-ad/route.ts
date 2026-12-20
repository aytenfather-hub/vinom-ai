import { fail, findClientPriceKey, ok, readJson, withUser } from '@/lib/server/http';
import { isRealData } from '@/lib/env';
import { adOn, adQuote, createAdPlan, listAds, SHOTS } from '@/lib/server/ads/product-ad';

/**
 * Product Ad («إعلان منتج») — real mode only, flag apps.product_ad (admins before).
 * GET  → { items: AdView[], quotes: { standard, pro } } (the caller's own; prices for 7 shots on the caller's plan, 9:16)
 * POST { assetIds: uuid[1..5] (own library images), brief?, aspect?, tier?, locale? }
 *   → 201 { ad } a draft plan of 7 shots with its server price (nothing is charged here).
 * Errors: 400 invalid_body | invalid_input | client_cost_forbidden, 402 resolution_locked, 422 brand_not_allowed |
 *         not_a_product | prompt_blocked, 429 rate_limited, 502 director_unavailable, 503 coming_soon.
 */
export const GET = withUser(async (user) => {
  if (!isRealData() || !(await adOn(user))) return ok({ items: [], quotes: null });
  const [items, std, pro] = await Promise.all([listAds(user), adQuote(user.id, 'standard', '9:16', SHOTS), adQuote(user.id, 'pro', '9:16', SHOTS)]);
  const total = (q: typeof std) => ('total' in q ? q.total : null);
  return ok({ items, quotes: { standard: total(std), pro: total(pro) } });
}, { real: true });

export const POST = withUser(async (user, req) => {
  if (!isRealData() || !(await adOn(user))) return fail(503, 'coming_soon', 'Coming soon');
  const body = await readJson(req);
  const bad = findClientPriceKey(body);
  if (bad) return fail(400, 'client_cost_forbidden', `Field "${bad}" is not allowed: cost is computed by the server.`);
  const r = await createAdPlan(user, body);
  return r.ok ? ok({ ad: r.ad }, { status: 201 }) : fail(r.status, r.code, r.message);
}, { real: true });
