import { z } from 'zod';
import { isRealData } from '@/lib/env';
import { fail, ok, readJson, withAdmin } from '@/lib/server/http';
import { audit } from '@/lib/server/admin';
import { auditReal } from '@/lib/server/gen/admin';
import { adminReviews, decideReview, rewardState } from '@/lib/server/reviews';

/** GET /api/admin/reviews?status=pending → reviews for the admin page, counts per status and the reward counter. */
export const GET = withAdmin(async (_admin, req) => {
  const s = new URL(req.url).searchParams.get('status');
  const status = s === 'approved' || s === 'rejected' || s === 'all' ? s : 'pending';
  const [list, reward] = await Promise.all([adminReviews(status), rewardState()]);
  return ok({ ...list, reward });
}, { real: true });

const body = z.object({ id: z.string().min(1).max(64), status: z.enum(['approved', 'rejected', 'pending']) });

/** POST { id, status } — approve, reject or move back to waiting. The customer's text is never changed here. */
export const POST = withAdmin(async (admin, req) => {
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_request', 'Invalid request');
  const { id, status } = parsed.data;
  const from = await decideReview(admin.impersonator ?? admin.id, id, status);
  if (!from) return fail(404, 'not_found', 'Review not found');
  if (isRealData()) await auditReal(admin, `review.${status}`, 'testimonial', id, { from, to: status });
  else audit(admin, `review.${status}`, id, `${from} → ${status}`);
  return ok({ ok: true });
}, { real: true });
