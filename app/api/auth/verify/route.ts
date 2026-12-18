import { z } from 'zod';
import { fail, latency, ok, readJson } from '@/lib/server/http';
import { getSessionUser } from '@/lib/server/session';
import { getDb } from '@/lib/server/db';
import { isRealData, NotConfiguredError } from '@/lib/env';
import { createUserClient } from '@/lib/supabase/server';
import { clientIp, rateLimit } from '@/lib/server/rate-limit';
import { authCallbackUrl, localeField, prefixFor } from '@/lib/server/auth/links';

const body = z.object({ action: z.enum(['resend', 'confirm']), email: z.string().trim().email().max(200).optional(), locale: localeField });
const COOLDOWN_MS = 60_000;
const g = globalThis as unknown as { __vinomVerifySent?: Map<string, number> };
const sent = (g.__vinomVerifySent ??= new Map());

/**
 * Email verification.
 * - resend: once per 60 s per address (and a per-IP cap). Same answer whether or not the address
 *   has an unconfirmed account.
 * - confirm: demo only (stands in for clicking the link). Real accounts confirm through the emailed link.
 */
export async function POST(req: Request) {
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_action');
  if (isRealData()) return realVerify(parsed.data);

  await latency(300, 700);
  const user = await getSessionUser();
  if (parsed.data.action === 'resend') {
    const key = user?.id ?? 'anon';
    const last = sent.get(key) ?? 0;
    const wait = last + COOLDOWN_MS - Date.now();
    if (wait > 0) return fail(429, 'cooldown', `Try again in ${Math.ceil(wait / 1000)}s`);
    sent.set(key, Date.now());
    return ok({ ok: true, cooldownSeconds: COOLDOWN_MS / 1000 });
  }
  if (!user) return fail(401, 'unauthorized', 'Sign in required');
  const row = getDb().users.get(user.id);
  if (row) row.emailVerified = true;
  return ok({ ok: true, emailVerified: true });
}

async function realVerify(d: z.infer<typeof body>) {
  if (d.action === 'confirm') return fail(400, 'use_email_link', 'Open the link in your email to confirm');
  const user = await getSessionUser();
  const email = (user?.email ?? d.email)?.toLowerCase();
  if (!email) return fail(400, 'invalid_email', 'Enter your email');
  try {
    if (!(await rateLimit('verify:ip', await clientIp()))) return fail(429, 'cooldown', `Try again in ${COOLDOWN_MS / 1000}s`);
    if (!(await rateLimit('verify:email', email))) return fail(429, 'cooldown', `Try again in ${COOLDOWN_MS / 1000}s`);
    const sb = await createUserClient();
    const { error } = await sb.auth.resend({ type: 'signup', email, options: { emailRedirectTo: authCallbackUrl(`${prefixFor(d.locale)}/onboarding`) } });
    if (error) console.error('[auth/verify]', error.code, error.message);
  } catch (e) {
    if (e instanceof NotConfiguredError) return fail(503, 'not_configured', 'Email confirmation is not set up yet');
    console.error('[auth/verify]', e instanceof Error ? e.message : e);
  }
  return ok({ ok: true, cooldownSeconds: COOLDOWN_MS / 1000 });
}
