import { fail, ok, withUser } from '@/lib/server/http';
import { isRealData } from '@/lib/env';
import { adOn, recompose } from '@/lib/server/ads/product-ad';

type Ctx = { params: Promise<{ id: string }> };

/** POST → the join failed (not the shots): run it again, free. */
export const POST = withUser<Ctx>(async (user, _req, ctx) => {
  if (!isRealData() || !(await adOn(user))) return fail(503, 'coming_soon', 'Coming soon');
  const r = await recompose(user, (await ctx.params).id);
  return r.ok ? ok({ ad: r.ad }) : fail(r.status, r.code, r.message);
}, { real: true });
