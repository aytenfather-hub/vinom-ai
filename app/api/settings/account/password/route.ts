import { createClient } from '@supabase/supabase-js';
import { fail, latency, ok, readJson, withUser } from '@/lib/server/http';
import { extrasFor, hashPassword, invalid, nowIso, summaryFor, verifyPassword } from '@/lib/server/settings';
import { passwordChangeSchema } from '@/components/settings/schemas';
import { isRealData, supabasePublic } from '@/lib/env';
import { getRealAuth } from '@/lib/server/auth/real';
import { realSettingsSummary } from '@/lib/server/auth/settings-real';
import { createServiceClient } from '@/lib/supabase/admin';
import { rateLimit } from '@/lib/server/rate-limit';

/**
 * POST { current, next, confirm }.
 * - Real accounts: the current password is checked with Supabase on a throw-away client (its session is closed
 *   right away; the browser's session is untouched), then the new one is set by the server. Same attempt limit as
 *   sign-in (per email). An account with no password yet (Google/Apple only) uses "Forgot password" instead.
 * - Demo accounts start without a password (any current password is accepted once); after the first change the
 *   current password is verified against the stored scrypt hash.
 */
export const POST = withUser(async (user, req) => {
  const parsed = passwordChangeSchema.safeParse(await readJson(req));
  if (!parsed.success) return invalid(parsed.error);
  if (isRealData()) {
    const a = await getRealAuth();
    const email = a?.user.email;
    if (!a?.profile || !email) return fail(401, 'unauthorized', 'Sign in required');
    if (!(await rateLimit('login:email', email))) return fail(429, 'rate_limited', 'Too many attempts. Try again in a few minutes.');
    const { url, key } = supabasePublic();
    if (!url || !key) return fail(503, 'unavailable', 'Unavailable right now');
    const probe = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
    const { data: signIn, error: signInErr } = await probe.auth.signInWithPassword({ email, password: parsed.data.current });
    if (signInErr || signIn.user?.id !== a.user.id) {
      if (signInErr && signInErr.code !== 'invalid_credentials' && signInErr.status !== 400) {
        console.error('[settings/password] check', signInErr.code, signInErr.message);
        return fail(503, 'unavailable', 'Unavailable right now');
      }
      return fail(400, 'wrong_password', 'wrongPassword');
    }
    await probe.auth.signOut({ scope: 'local' }).catch(() => {});
    const { error } = await createServiceClient().auth.admin.updateUserById(a.user.id, { password: parsed.data.next });
    if (error) {
      if (error.code === 'weak_password') return fail(400, 'weak_password', 'passwordWeak');
      if (error.code === 'same_password') return fail(400, 'same_password', 'passwordSame');
      console.error('[settings/password] update', error.code, error.message);
      return fail(400, 'update_failed', 'Could not update the password');
    }
    return ok({ settings: await realSettingsSummary(a.user, a.profile) });
  }
  await latency(400, 800);
  const x = extrasFor(user.id);
  if (x.passwordHash && !verifyPassword(parsed.data.current, x.passwordHash)) return fail(400, 'wrong_password', 'wrongPassword');
  x.passwordHash = hashPassword(parsed.data.next);
  x.passwordChangedAt = nowIso();
  return ok({ settings: summaryFor(user) });
}, { real: true });
