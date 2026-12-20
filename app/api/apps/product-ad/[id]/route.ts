import { fail, findClientPriceKey, ok, readJson, withUser } from '@/lib/server/http';
import { isRealData } from '@/lib/env';
import { adOn, getAd, patchAd } from '@/lib/server/ads/product-ad';

type Ctx = { params: Promise<{ id: string }> };

/** GET → { ad } (owner only; a running ad moves one step on each read). */
export const GET = withUser<Ctx>(async (user, _req, ctx) => {
  if (!isRealData() || !(await adOn(user))) return fail(404, 'not_found', 'Ad not found.');
  const ad = await getAd(user, (await ctx.params).id);
  return ad ? ok({ ad }) : fail(404, 'not_found', 'Ad not found.');
}, { real: true });

/** PATCH { tier?, aspect?, title?, shots?: [{ n, title?, framePrompt?, motionPrompt?, removed? }] } → { ad } (draft only; new price). */
export const PATCH = withUser<Ctx>(async (user, req, ctx) => {
  if (!isRealData() || !(await adOn(user))) return fail(404, 'not_found', 'Ad not found.');
  const body = await readJson(req);
  const bad = findClientPriceKey(body);
  if (bad) return fail(400, 'client_cost_forbidden', `Field "${bad}" is not allowed: cost is computed by the server.`);
  const r = await patchAd(user, (await ctx.params).id, body);
  return r.ok ? ok({ ad: r.ad }) : fail(r.status, r.code, r.message);
}, { real: true });
