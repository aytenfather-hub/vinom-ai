import { fail, ok, withUser } from '@/lib/server/http';
import { isRealData } from '@/lib/env';
import { rateLimit } from '@/lib/server/rate-limit';
import { featureOn } from '@/lib/server/gen/agents';
import { clearPreferences, learnedPreferences } from '@/lib/server/brain';

/** GET what VINOM learned from your own generations; DELETE forgets it (flag `brain.preferences`). */
export const GET = withUser(async (user) => {
  if (!isRealData() || !(await featureOn('brain.preferences'))) return fail(503, 'coming_soon', 'Coming soon');
  return ok(await learnedPreferences(user.id));
}, { real: true });

export const DELETE = withUser(async (user) => {
  if (!isRealData() || !(await featureOn('brain.preferences'))) return fail(503, 'coming_soon', 'Coming soon');
  if (!(await rateLimit('brain:user', user.id))) return fail(429, 'rate_limited', 'Too many changes, try again later.');
  await clearPreferences(user.id);
  return ok(await learnedPreferences(user.id));
}, { real: true });
