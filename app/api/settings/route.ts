import { fail, ok, withUser } from '@/lib/server/http';
import { extrasFor, summaryFor } from '@/lib/server/settings';
import { isRealData } from '@/lib/env';
import { getRealAuth } from '@/lib/server/auth/real';
import { realSettingsSummary } from '@/lib/server/auth/settings-real';

/**
 * GET /api/settings — settings-only fields for the signed-in user (no secrets).
 * Signing in again during the 30-day deletion grace period cancels a scheduled deletion
 * (real accounts: done in getRealSessionUser, before this runs).
 */
export const GET = withUser(async (user) => {
  if (isRealData()) {
    const a = await getRealAuth();
    if (!a?.profile) return fail(401, 'unauthorized', 'Sign in required');
    return ok({ settings: await realSettingsSummary(a.user, a.profile) });
  }
  const x = extrasFor(user.id);
  if (x.deletionRequestedAt && !user.impersonator) delete x.deletionRequestedAt;
  return ok({ settings: summaryFor(user) });
}, { real: true });
