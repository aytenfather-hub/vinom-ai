import { fail, latency, ok, withUser } from '@/lib/server/http';
import { getDb } from '@/lib/server/db';

/** POST — undo "cancel at period end" (keeps the current period and plan). */
export const POST = withUser(async (user) => {
  await latency(400, 800);
  const sub = getDb().subscriptions.get(user.id);
  if (!sub) return fail(404, 'not_found');
  sub.cancelAtPeriodEnd = false;
  sub.status = 'active';
  return ok({ subscription: sub });
});
