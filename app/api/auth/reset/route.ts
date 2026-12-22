import { z } from 'zod';
import { fail, latency, ok, readJson } from '@/lib/server/http';
import { isRealData } from '@/lib/env';
import { cookies } from 'next/headers';
import { createUserClient } from '@/lib/supabase/server';
import { checkRecoveryPass, RECOVERY_COOKIE, RECOVERY_MAX_AGE_SEC } from '@/lib/server/auth/recovery-pass';

const body = z.object({ token: z.string().max(500).nullish(), password: z.string().min(8).max(200) });


/**
 * Set a new password.
 * - Real mode: only inside a recovery session (the user arrived from the emailed reset link).
 *   A normal signed-in session cannot use this route to skip "current password" checks.
 *   Afterwards every session of the account is signed out, so the user logs in with the new password.
 * - Demo: any token works except the literal "expired" (to demo the error state).
 */
export async function POST(req: Request) {
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_reset', parsed.error.issues[0]?.message ?? 'Invalid');
  if (!isRealData()) {
    await latency(500, 900);
    if (!parsed.data.token) return fail(410, 'token_expired', 'This reset link is incomplete');
    if (parsed.data.token === 'expired') return fail(410, 'token_expired', 'This reset link has expired');
    return ok({ ok: true });
  }
  try {
    const sb = await createUserClient();
    const { data } = await sb.auth.getClaims();
    const amr = (data?.claims.amr ?? []) as unknown[];
    const now = Math.floor(Date.now() / 1000);
    const recovery = amr.some((m) => typeof m === 'object' && m !== null && (m as { method?: string }).method === 'recovery' && now - Number((m as { timestamp?: number }).timestamp ?? 0) < RECOVERY_MAX_AGE_SEC);
    // the emailed link's proof (set by /api/auth/callback for type=recovery): Supabase itself marks that session "otp"
    const jar = await cookies();
    const pass = checkRecoveryPass(jar.get(RECOVERY_COOKIE)?.value, String(data?.claims.sub ?? ''));
    if (!recovery && !pass) return fail(410, 'token_expired', 'This reset link has expired');
    const { error } = await sb.auth.updateUser({ password: parsed.data.password });
    if (error) {
      if (error.code === 'same_password') return fail(400, 'same_password', 'Choose a password you have not used here before');
      if (error.code === 'weak_password') return fail(400, 'weak_password', 'Choose a stronger password');
      console.error('[auth/reset]', error.code, error.message);
      return fail(400, 'reset_failed', 'Could not update the password');
    }
    await sb.auth.signOut({ scope: 'global' });
    jar.delete({ name: RECOVERY_COOKIE, path: '/api/auth/reset' }); // one use
    return ok({ ok: true });
  } catch (e) {
    console.error('[auth/reset]', e instanceof Error ? e.message : e);
    return fail(500, 'internal', 'Something went wrong');
  }
}
