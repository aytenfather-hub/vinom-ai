import { z } from 'zod';
import { fail, ok, readJson } from '@/lib/server/http';
import { isRealData, NotConfiguredError } from '@/lib/env';
import { getRealAuth } from '@/lib/server/auth/real';
import { consumeRecoveryCode, deleteRecoveryCodes, verifiedTotp, verifyTotp } from '@/lib/server/auth/mfa';
import { createServiceClient } from '@/lib/supabase/admin';
import { rateLimit } from '@/lib/server/rate-limit';
import { grantDailyCredits } from '@/lib/server/auth/credits-real';

const body = z.union([
  z.object({ code: z.string().regex(/^\d{6}$/) }),
  z.object({ recoveryCode: z.string().trim().min(10).max(20) }),
]);

/**
 * Second sign-in step for accounts with two-factor on (after a password or Google sign-in).
 *  { code }         6 digits from the authenticator app → the session becomes aal2.
 *  { recoveryCode } a one-time backup code → two-factor is turned off (the user set it up again
 *                   later); Supabase may end the session, then the client asks to sign in again.
 * Rate-limited per user. Real accounts only.
 */
export async function POST(req: Request) {
  if (!isRealData()) return fail(404, 'not_found');
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_code', 'Enter the 6-digit code');
  try {
    const a = await getRealAuth();
    if (!a) return fail(401, 'unauthorized', 'Sign in first');
    if (!a.mfaPending) return ok({ ok: true });
    const factor = verifiedTotp(a.user);
    if (!factor) return ok({ ok: true });
    if (!(await rateLimit('mfa:user', a.user.id))) return fail(429, 'rate_limited', 'Too many attempts. Try again in a few minutes.');

    if ('code' in parsed.data) {
      if (!(await verifyTotp(a.sb, factor.id, parsed.data.code))) return fail(400, 'invalid_code', 'That code is not right');
      return (await activeOrSignOut(a.sb, a.user.id)) ?? ok({ ok: true });
    }

    if (!(await consumeRecoveryCode(a.user.id, parsed.data.recoveryCode))) return fail(400, 'invalid_code', 'That recovery code is not right or was used');
    const admin = createServiceClient();
    const { error } = await admin.auth.admin.mfa.deleteFactor({ userId: a.user.id, id: factor.id });
    if (error) throw error;
    await deleteRecoveryCodes(a.user.id);
    // Removing a verified factor can end the user's sessions: then they sign in again with the password alone.
    const still = await a.sb.auth.getUser();
    if (still.error || !still.data.user) return ok({ ok: true, twoFactorDisabled: true, signInAgain: true });
    return (await activeOrSignOut(a.sb, a.user.id)) ?? ok({ ok: true, twoFactorDisabled: true });
  } catch (e) {
    if (e instanceof NotConfiguredError) return fail(503, 'not_configured', 'Sign-in is not set up yet');
    console.error('[auth/mfa]', e instanceof Error ? e.message : e);
    return fail(500, 'internal', 'Something went wrong');
  }
}

/** The profile is readable only now (aal2): suspended or banned accounts stop here. */
async function activeOrSignOut(sb: NonNullable<Awaited<ReturnType<typeof getRealAuth>>>['sb'], userId: string) {
  const { data: profile } = await sb.from('profiles').select('status').eq('user_id', userId).maybeSingle();
  if (profile?.status === 'active') {
    await grantDailyCredits(userId);
    return null;
  }
  await sb.auth.signOut({ scope: 'local' });
  return fail(403, 'account_disabled', 'This account is not active');
}
