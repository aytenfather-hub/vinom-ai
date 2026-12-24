import { ok, withUser } from '@/lib/server/http';
import { myReview, rewardState } from '@/lib/server/reviews';

/** GET /api/reviews/me → the signed-in person's own review (or null) and whether a new review still earns credits. */
export const GET = withUser(async (user) => {
  const [review, reward] = await Promise.all([myReview(user.id), rewardState()]);
  return ok({ review, rewardOpen: reward.open, rewardAmount: reward.amount }, { headers: { 'Cache-Control': 'private, no-store' } });
}, { real: true });
