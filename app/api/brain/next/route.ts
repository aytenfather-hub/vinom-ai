import { fail, ok, withUser } from '@/lib/server/http';
import { isRealData } from '@/lib/env';
import { featureOn } from '@/lib/server/gen/agents';
import { nextSteps } from '@/lib/server/brain';

/** GET /api/brain/next — the next step after your latest result (flag `brain.next_step`; rules only, free). */
export const GET = withUser(async (user) => {
  if (!isRealData() || !(await featureOn('brain.next_step'))) return fail(503, 'coming_soon', 'Coming soon');
  return ok(await nextSteps(user.id));
}, { real: true });
