import { fail, ok, readJson, withUser } from '@/lib/server/http';
import { isRealData } from '@/lib/env';
import { rateLimit } from '@/lib/server/rate-limit';
import { featureOn } from '@/lib/server/gen/agents';
import { BrandKitInput, getBrandKit, saveBrandKit } from '@/lib/server/brain';

/** GET/PUT /api/brain/brand-kit — the signed-in user's own brand kit (flag `brain.brand_kit`). */
export const GET = withUser(async (user) => {
  if (!isRealData() || !(await featureOn('brain.brand_kit'))) return fail(503, 'coming_soon', 'Coming soon');
  return ok({ kit: await getBrandKit(user.id) });
}, { real: true });

export const PUT = withUser(async (user, req) => {
  if (!isRealData() || !(await featureOn('brain.brand_kit'))) return fail(503, 'coming_soon', 'Coming soon');
  if (!(await rateLimit('brain:user', user.id))) return fail(429, 'rate_limited', 'Too many changes, try again later.');
  const parsed = BrandKitInput.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_body', parsed.error.issues[0]?.message ?? 'Invalid brand kit');
  const r = await saveBrandKit(user.id, parsed.data);
  if (r === 'bad_logo') return fail(400, 'bad_logo', 'The logo must be one of your own images.');
  return ok({ kit: await getBrandKit(user.id) });
}, { real: true });
