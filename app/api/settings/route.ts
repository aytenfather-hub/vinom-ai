import { ok, withUser } from '@/lib/server/http';
import { extrasFor, summaryFor } from '@/lib/server/settings';

/**
 * GET /api/settings — settings-only fields for the signed-in user (no secrets).
 * Signing in again during the 30-day deletion grace period cancels a scheduled deletion (demo behaviour).
 */
export const GET = withUser((user) => {
  const x = extrasFor(user.id);
  if (x.deletionRequestedAt && !user.impersonator) delete x.deletionRequestedAt;
  return ok({ settings: summaryFor(user) });
});
