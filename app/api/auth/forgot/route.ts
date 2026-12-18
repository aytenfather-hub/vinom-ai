import { z } from 'zod';
import { fail, latency, ok, readJson } from '@/lib/server/http';
import { isRealData, NotConfiguredError } from '@/lib/env';
import { createUserClient } from '@/lib/supabase/server';
import { clientIp, rateLimit } from '@/lib/server/rate-limit';
import { authCallbackUrl, localeField, prefixFor } from '@/lib/server/auth/links';

const body = z.object({ email: z.string().trim().email().max(200), locale: localeField });

/**
 * "Send reset link". Always answers the same way whether or not the email has an account
 * (no account enumeration). Real mode: Supabase sends the link, which lands on /api/auth/callback
 * and then /reset-password with a short-lived recovery session.
 */
export async function POST(req: Request) {
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_email', 'Enter a valid email');
  if (!isRealData()) {
    await latency(500, 900);
    return ok({ ok: true });
  }
  const email = parsed.data.email.toLowerCase();
  try {
    if (!(await rateLimit('forgot:ip', await clientIp()))) return fail(429, 'rate_limited', 'Too many requests. Try again later.');
    // Over the per-email limit: answer as usual but send nothing (no hint about the account).
    if (!(await rateLimit('forgot:email', email))) return ok({ ok: true });
    const sb = await createUserClient();
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: authCallbackUrl(`${prefixFor(parsed.data.locale)}/reset-password`) });
    if (error) console.error('[auth/forgot]', error.code, error.message);
  } catch (e) {
    if (e instanceof NotConfiguredError) return fail(503, 'not_configured', 'Password reset is not set up yet');
    console.error('[auth/forgot]', e instanceof Error ? e.message : e);
  }
  return ok({ ok: true });
}
