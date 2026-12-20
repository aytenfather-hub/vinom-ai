import { z } from 'zod';
import { fail, latency, ok, readJson, withUser } from '@/lib/server/http';
import { getDb } from '@/lib/server/db';
import { clearSession } from '@/lib/server/session';
import { extrasFor, invalid, nowIso } from '@/lib/server/settings';
import { isRealData } from '@/lib/env';
import { getRealAuth } from '@/lib/server/auth/real';
import { createServiceClient } from '@/lib/supabase/admin';
import { rateLimit } from '@/lib/server/rate-limit';
import { setCancelAtPeriodEnd } from '@/lib/server/billing/service';

const body = z.object({ confirm: z.string().max(60) });

/**
 * POST { confirm: <username> } — schedules account deletion (30-day grace period) and signs out.
 * Real accounts: profiles.deletion_requested_at is set by the server, every device is signed out,
 * signing in again within 30 days cancels it, and /api/cron/purge-accounts erases the account
 * (files, then the Supabase user, which cascades to every row) once the 30 days are over.
 * Demo accounts are not actually erased so the shared demo keeps working; signing in again cancels it.
 */
export const POST = withUser(async (user, req) => {
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return invalid(parsed.error);
  if (isRealData()) {
    if (!(await rateLimit('account:delete', user.id))) return fail(429, 'rate_limited', 'tooMany');
    const a = await getRealAuth();
    if (!a?.profile || parsed.data.confirm !== a.profile.username) return fail(400, 'invalid', 'confirmMismatch');
    const { error } = await createServiceClient().from('profiles').update({ deletion_requested_at: new Date().toISOString() }).eq('user_id', user.id);
    if (error) throw error;
    // Terms 14.1: deleting the account cancels any paid plan at the end of the period already paid for
    await setCancelAtPeriodEnd(user.id, true).catch((e) => console.error('[account-delete] plan not cancelled', (e as Error).message?.slice(0, 120)));
    await a.sb.auth.signOut({ scope: 'global' });
    await clearSession();
    return ok({ ok: true });
  }
  await latency(500, 900);
  const profile = getDb().profiles.get(user.id);
  if (!profile || parsed.data.confirm !== profile.username) return fail(400, 'invalid', 'confirmMismatch');
  extrasFor(user.id).deletionRequestedAt = nowIso();
  getDb().sessions = getDb().sessions.filter((s) => s.userId !== user.id || s.current);
  await clearSession();
  return ok({ ok: true });
}, { real: true });
