import { ok, withUser } from '@/lib/server/http';
import { rateLimit } from '@/lib/server/rate-limit';
import { promptDue, rewardState } from '@/lib/server/reviews';

/**
 * POST /api/reviews/prompt → { show, rewardOpen }. Called after a successful generation: the server decides
 * whether the "rate VINOM" window opens (first success, then at most once every 5 successes, never after a review)
 * and records the showing.
 */
export const POST = withUser(async (user) => {
  if (!(await rateLimit('review:prompt', user.id))) return ok({ show: false, rewardOpen: false });
  const show = await promptDue(user.id);
  const reward = show ? await rewardState() : null;
  return ok({ show, rewardOpen: reward?.open ?? false, rewardAmount: reward?.amount ?? 0 }, { headers: { 'Cache-Control': 'private, no-store' } });
}, { real: true });
