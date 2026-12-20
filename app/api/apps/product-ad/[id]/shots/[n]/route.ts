import { fail, ok, readJson, withUser } from '@/lib/server/http';
import { isRealData } from '@/lib/env';
import { adOn, removeFailedShot, retryShot } from '@/lib/server/ads/product-ad';

type Ctx = { params: Promise<{ id: string; n: string }> };

/** POST { action: 'retry' | 'remove' } on a failed shot: «أعد اللقطة دي بس» (charged again at its price) or drop it. */
export const POST = withUser<Ctx>(async (user, req, ctx) => {
  if (!isRealData() || !(await adOn(user))) return fail(503, 'coming_soon', 'Coming soon');
  const { id, n } = await ctx.params;
  const num = Number(n);
  if (!Number.isInteger(num) || num < 1 || num > 7) return fail(400, 'invalid_body', 'Unknown shot.');
  const body = (await readJson(req)) as { action?: string } | null;
  const r = body?.action === 'remove' ? await removeFailedShot(user, id, num) : await retryShot(user, id, num);
  return r.ok ? ok({ ad: r.ad }) : fail(r.status, r.code, r.message);
}, { real: true });
