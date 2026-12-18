import { z } from 'zod';
import { fail, latency, ok, readJson, withUser } from '@/lib/server/http';
import { getDb } from '@/lib/server/db';
import { clearSession } from '@/lib/server/session';
import { extrasFor, invalid, nowIso } from '@/lib/server/settings';

const body = z.object({ confirm: z.string().max(60) });

/**
 * POST { confirm: <username> } — schedules account deletion (30-day grace period, demo) and signs out.
 * Demo accounts are not actually erased so the shared demo keeps working; signing in again cancels it.
 */
export const POST = withUser(async (user, req) => {
  await latency(500, 900);
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return invalid(parsed.error);
  const profile = getDb().profiles.get(user.id);
  if (!profile || parsed.data.confirm !== profile.username) return fail(400, 'invalid', 'confirmMismatch');
  extrasFor(user.id).deletionRequestedAt = nowIso();
  getDb().sessions = getDb().sessions.filter((s) => s.userId !== user.id || s.current);
  await clearSession();
  return ok({ ok: true });
});
