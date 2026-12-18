import { z } from 'zod';
import { fail, latency, ok, readJson } from '@/lib/server/http';
import { setSession } from '@/lib/server/session';
import { getDb } from '@/lib/server/db';
import { DEMO_USERS } from '@/lib/server/seed';
import { isRealData, NotConfiguredError } from '@/lib/env';
import { createUserClient } from '@/lib/supabase/server';
import { clientIp, rateLimit } from '@/lib/server/rate-limit';
import { verifiedTotp } from '@/lib/server/auth/mfa';
import { grantDailyCredits } from '@/lib/server/auth/credits-real';

const body = z.object({ email: z.string().trim().email().max(200), password: z.string().min(1).max(200) });

export async function POST(req: Request) {
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_credentials', 'Enter a valid email and password');
  const email = parsed.data.email.toLowerCase();
  return isRealData() ? realLogin(email, parsed.data.password) : demoLogin(email);
}

/** Supabase Auth: rate-limited per IP and per email; unconfirmed and disabled accounts are refused; 2FA asks for a code next. */
async function realLogin(email: string, password: string) {
  try {
    if (!(await rateLimit('login:ip', await clientIp())) || !(await rateLimit('login:email', email))) {
      return fail(429, 'rate_limited', 'Too many attempts. Try again in a few minutes.');
    }
    const sb = await createUserClient();
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error || !data.user) {
      if (error?.code === 'email_not_confirmed') return fail(403, 'email_not_confirmed', 'Confirm your email first');
      if (error?.code === 'invalid_credentials' || error?.status === 400) return fail(401, 'invalid_credentials', 'Wrong email or password');
      // network failure / auth server down: never report it as a wrong password
      console.error('[auth/login]', error?.name, error?.code, error?.message);
      return fail(503, 'unavailable', 'Sign-in is unavailable right now');
    }
    // Two-factor on: the password alone gives a limited (aal1) session; the code step (/api/auth/mfa)
    // completes the sign-in and checks the account status, which the database hides until then.
    if (verifiedTotp(data.user)) return ok({ ok: true, mfaRequired: true });
    const { data: profile } = await sb.from('profiles').select('status').eq('user_id', data.user.id).maybeSingle();
    if (profile?.status !== 'active') {
      await sb.auth.signOut({ scope: 'local' });
      return fail(403, 'account_disabled', 'This account is not active');
    }
    await grantDailyCredits(data.user.id);
    return ok({ ok: true, userId: data.user.id });
  } catch (e) {
    if (e instanceof NotConfiguredError) return fail(503, 'not_configured', 'Sign-in is not set up yet');
    console.error('[auth/login]', e instanceof Error ? e.message : e);
    return fail(500, 'internal', 'Something went wrong');
  }
}

/** Demo login: any email/password works. Emails containing "admin" → admin demo, "free" → free demo, else Pro demo. */
async function demoLogin(email: string) {
  await latency(300, 700);
  const db = getDb();
  const existing = [...db.users.values()].find((u) => u.email === email);
  const id = existing?.id ?? (email.includes('admin') ? DEMO_USERS.admin : email.includes('free') ? DEMO_USERS.free : DEMO_USERS.pro);
  await setSession(id);
  return ok({ ok: true, userId: id });
}
