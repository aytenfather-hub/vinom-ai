import { pathPrefix } from '@/i18n/routing';
import { fail, latency, ok, readJson, withUser } from '@/lib/server/http';
import { getDb } from '@/lib/server/db';
import { extrasFor, invalid, nowIso, summaryFor } from '@/lib/server/settings';
import { emailSchema } from '@/components/settings/schemas';
import { isRealData, NotConfiguredError } from '@/lib/env';
import { getRealAuth } from '@/lib/server/auth/real';
import { realSettingsSummary } from '@/lib/server/auth/settings-real';
import { authCallbackUrl } from '@/lib/server/auth/links';
import { rateLimit } from '@/lib/server/rate-limit';
import { createServiceClient } from '@/lib/supabase/admin';

/**
 * POST /api/settings/account/email { email } — starts an email change.
 * Real accounts: Supabase Auth sends the confirmation link(s) through our Send Email hook
 * (to the new address, and to the current one too when "Secure email change" is on);
 * the address only changes once the links are opened. Demo: a mock pending change.
 */
export const POST = withUser(async (user, req) => {
  const parsed = emailSchema.safeParse(await readJson(req));
  if (!parsed.success) return invalid(parsed.error);
  const { email } = parsed.data;
  if (email === user.email) return fail(400, 'invalid', 'emailSame');

  if (isRealData()) {
    try {
      if (!(await rateLimit('email:change', user.id))) return fail(429, 'rate_limited', 'tooMany');
    } catch (e) {
      if (e instanceof NotConfiguredError) return fail(503, 'not_configured', 'emailNotSent');
      throw e;
    }
    const a = await getRealAuth();
    if (!a?.profile) return fail(401, 'unauthorized', 'Sign in required');
    const prefix = pathPrefix(a.profile.locale);
    const { data, error } = await a.sb.auth.updateUser({ email }, { emailRedirectTo: authCallbackUrl(`${prefix}/app/settings/account`) });
    if (error) {
      if (error.code === 'email_exists') return fail(409, 'email_taken', 'emailTaken');
      if (error.code === 'over_email_send_rate_limit' || error.status === 429) return fail(429, 'rate_limited', 'tooMany');
      if (error.code === 'email_address_invalid' || error.code === 'validation_failed') return fail(400, 'invalid', 'email');
      console.error('[settings/email] change failed', error.code ?? error.status);
      return fail(502, 'email_failed', 'emailNotSent');
    }
    return ok({ settings: await realSettingsSummary(data.user, a.profile) });
  }

  await latency(300, 700);
  if ([...getDb().users.values()].some((u) => u.id !== user.id && u.email === email)) return fail(409, 'email_taken', 'emailTaken');
  const x = extrasFor(user.id);
  x.pendingEmail = email;
  x.emailSentAt = nowIso();
  return ok({ settings: summaryFor(user) });
}, { real: true });

/** DELETE — cancel a pending email change (the links already sent stop working). */
export const DELETE = withUser(async (user) => {
  if (isRealData()) {
    const a = await getRealAuth();
    if (!a?.profile) return fail(401, 'unauthorized', 'Sign in required');
    const { error } = await createServiceClient().rpc('auth_cancel_email_change', { p_user: user.id });
    if (error) throw error;
    const { data, error: userError } = await a.sb.auth.getUser();
    if (userError || !data.user) return fail(401, 'unauthorized', 'Sign in required');
    return ok({ settings: await realSettingsSummary(data.user, a.profile) });
  }
  await latency();
  const x = extrasFor(user.id);
  delete x.pendingEmail;
  delete x.emailSentAt;
  return ok({ settings: summaryFor(user) });
}, { real: true });
