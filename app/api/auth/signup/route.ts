import { z } from 'zod';
import { fail, latency, ok, readJson } from '@/lib/server/http';
import { setSession } from '@/lib/server/session';
import { getDb, newId, nowIso } from '@/lib/server/db';
import { isRealData, NotConfiguredError } from '@/lib/env';
import { createUserClient } from '@/lib/supabase/server';
import { clientIp, rateLimit } from '@/lib/server/rate-limit';
import { verifyTurnstile } from '@/lib/server/security/turnstile';
import { authCallbackUrl, localeField, prefixFor } from '@/lib/server/auth/links';
import { linkSignup, signupAttempt } from '@/lib/server/auth/signup-guard';
import { LEGAL_UPDATED } from '@/lib/content/legal-texts.generated';
import { recordLegalConsent, requestMeta } from '@/lib/server/billing/evidence';
import { sanitizeAttribution } from '@/lib/attribution';
import { recordSignupSource } from '@/lib/server/auth/signup-source';
import { isDisposableEmail } from '@/lib/disposable-email';

const body = z.object({
  name: z.string().trim().min(1).max(80),
  email: z.string().trim().email().max(200),
  password: z.string().min(8).max(200),
  locale: localeField,
  /** The required box: 18 or older + Terms + Privacy Policy. Recorded with the version and time on the account. */
  terms: z.literal(true),
  /** Where the visitor came from (UTM tags / referring site), cleaned again on the server. Optional. */
  src: z.unknown().optional(),
  /** Cloudflare Turnstile token (required once TURNSTILE_SECRET_KEY is set). */
  captcha: z.string().max(4096).optional(),
});

export async function POST(req: Request) {
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_signup', parsed.error.issues[0]?.message ?? 'Invalid');
  // temporary inboxes can't open accounts (keeps the one-time free trial for real people)
  if (isDisposableEmail(parsed.data.email)) return fail(400, 'disposable_email', 'Temporary email addresses can’t be used. Sign up with your own email.');
  return isRealData() ? realSignup(parsed.data) : demoSignup(parsed.data);
}

/**
 * Supabase Auth sign-up. The database trigger creates the profile, empty wallet and free plan.
 * The answer is the same whether or not the email already has an account (no account enumeration):
 * the client always moves on to "check your inbox".
 */
async function realSignup(d: z.infer<typeof body>) {
  try {
    const ip = await clientIp();
    if (!(await rateLimit('signup:ip', ip))) return fail(429, 'rate_limited', 'Too many sign-ups from this network. Try again later.');
    if (!(await verifyTurnstile(d.captcha, ip))) return fail(400, 'captcha_failed', 'Please complete the security check and try again.');
    // daily cap on new accounts per network / device (logged; admins are alerted when it blocks)
    const guard = await signupAttempt('email');
    if (!guard.allowed) return fail(429, 'signup_limit', 'Too many new accounts from this network or device today. Try again tomorrow.');
    const sb = await createUserClient();
    const acceptedAt = new Date().toISOString();
    const { data, error } = await sb.auth.signUp({
      email: d.email.toLowerCase(),
      password: d.password,
      options: { emailRedirectTo: authCallbackUrl(`${prefixFor(d.locale)}/onboarding`), data: { name: d.name, locale: d.locale ?? 'en', terms_version: LEGAL_UPDATED, terms_accepted_at: acceptedAt, age_confirmed: true } },
    });
    if (error) {
      if (error.code === 'weak_password') return fail(400, 'weak_password', 'Choose a stronger password');
      if (error.code === 'over_email_send_rate_limit' || error.status === 429) return fail(429, 'rate_limited', 'Too many emails sent. Try again later.');
      if (error.code === 'user_already_exists' || error.code === 'email_exists') return ok({ ok: true, needsConfirmation: true });
      console.error('[auth/signup]', error.name, error.code, error.message);
      if (!error.status || error.status >= 500) return fail(503, 'unavailable', 'Sign-up is unavailable right now');
      return fail(400, 'signup_failed', 'We could not create the account');
    }
    // a new account (not an existing email, which Auth answers with an empty identities list)
    if (data.user?.id && (data.user.identities?.length ?? 0) > 0) {
      if (guard.eventId) await linkSignup(guard.eventId, data.user.id);
      // dispute evidence: Terms + Privacy acceptance with version, time, IP and user agent (append-only, 6 years)
      await recordLegalConsent({ userId: data.user.id, source: 'signup_email', locale: d.locale === 'ar' ? 'ar' : 'en', meta: await requestMeta(), at: acceptedAt });
      await recordSignupSource(data.user.id, 'email', sanitizeAttribution(d.src));
    }
    return ok({ ok: true, needsConfirmation: !data.session });
  } catch (e) {
    if (e instanceof NotConfiguredError) return fail(503, 'not_configured', 'Sign-up is not set up yet');
    console.error('[auth/signup]', e instanceof Error ? e.message : e);
    return fail(500, 'internal', 'Something went wrong');
  }
}

async function demoSignup(d: z.infer<typeof body>) {
  await latency(400, 800);
  const db = getDb();
  const email = d.email.toLowerCase();
  if ([...db.users.values()].some((u) => u.email === email)) return fail(409, 'email_taken', 'This email already has an account');
  const id = newId('u');
  const base = email.split('@')[0].replace(/[^a-z0-9.]/g, '').slice(0, 20) || 'creator';
  let username = base;
  let n = 1;
  while ([...db.profiles.values()].some((p) => p.username === username)) username = `${base}${n++}`;
  db.users.set(id, { id, email, role: 'user', status: 'active', createdAt: nowIso(), lastSeenAt: nowIso(), emailVerified: false, identities: [], twoFactorEnabled: false });
  db.profiles.set(id, { userId: id, username, displayName: d.name, avatarSeed: username, bio: '', links: [], interests: [], followers: 0, following: 0, likes: 0, onboarded: false });
  const proPrefs = db.preferences.get('u_pro')!;
  db.preferences.set(id, { ...structuredClone(proPrefs), userId: id });
  db.wallets.set(id, { userId: id, balance: 0, held: 0, lifetimeSpent: 0 });
  db.subscriptions.set(id, { id: newId('sub'), userId: id, planId: 'free', interval: 'monthly', status: 'active', currentPeriodEnd: new Date(Date.now() + 30 * 864e5).toISOString(), cancelAtPeriodEnd: false, createdAt: nowIso() });
  await recordSignupSource(id, 'email', sanitizeAttribution(d.src));
  await setSession(id);
  return ok({ ok: true, userId: id, needsConfirmation: false });
}
