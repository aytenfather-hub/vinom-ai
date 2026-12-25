import { z } from 'zod';
import { fail, ok, readJson, withUser } from '@/lib/server/http';
import { rateLimit } from '@/lib/server/rate-limit';
import { publicReviews, rewardState, submitReview } from '@/lib/server/reviews';
import { REVIEW_MAX_TEXT } from '@/config/reviews';

/** GET /api/reviews?offset=0 — approved reviews whose authors agreed to publish (newest first, 12 a page). */
export async function GET(req: Request) {
  const offset = Math.max(0, Math.min(10_000, Math.floor(Number(new URL(req.url).searchParams.get('offset')) || 0)));
  const [list, reward] = await Promise.all([publicReviews(12, offset), rewardState()]);
  return ok({ ...list, rewardOpen: reward.open, rewardAmount: reward.amount }, { headers: { 'Cache-Control': 'public, max-age=60, s-maxage=300' } });
}

const body = z.object({
  stars: z.number().int().min(1).max(5),
  text: z.string().max(REVIEW_MAX_TEXT).default(''),
  name: z.string().trim().min(1).max(40),
  role: z.string().max(60).default(''),
  consent: z.literal(true),
  locale: z.enum(['ar', 'en']).default('ar'),
  source: z.enum(['prompt', 'section', 'account']).default('section'),
});

/**
 * POST { stars, text?, name, role?, consent: true } → { code, rewarded }. One review per account (the id comes
 * from the session). The reward is decided on the server only: never sent by the client.
 */
export const POST = withUser(async (user, req) => {
  // staff viewing as a customer can never write (or earn credits for) a review in their name
  if (user.impersonator) return fail(403, 'impersonating', 'Reviews are written by the customer only.');
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) {
    const consent = parsed.error.issues.some((i) => i.path[0] === 'consent');
    return fail(400, consent ? 'consent_required' : 'invalid_review', consent ? 'Tick the box to agree to publish your review.' : 'Check the stars and your first name.');
  }
  if (!(await rateLimit('review:user', user.id))) return fail(429, 'rate_limited', 'Too many tries. Try again later.');
  const r = await submitReview(user.id, parsed.data);
  if (r.code === 'already') return fail(409, 'already_reviewed', 'You have already shared your review. Thank you!');
  if (r.code === 'invalid') return fail(400, 'invalid_review', 'Check the stars and your first name.');
  return ok({ ok: true, rewarded: r.rewarded });
}, { real: true });
