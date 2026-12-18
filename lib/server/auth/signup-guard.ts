import 'server-only';
import { isIP } from 'node:net';
import { randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import { createServiceClient } from '@/lib/supabase/admin';
import { clientIp } from '@/lib/server/rate-limit';

/**
 * Limits how many new accounts one network (IP) or one browser may open per day (the numbers live in
 * app_settings: signup.max_per_ip_day / signup.max_per_device_day, editable by admins). Every attempt
 * is logged in signup_events and a blocked one raises an admin alert.
 */
export const DEVICE_COOKIE = 'vinom_did';

/** Long-lived random id for this browser (not linked to the account; only used to count sign-ups). */
export async function deviceId(): Promise<string> {
  const jar = await cookies();
  const cur = jar.get(DEVICE_COOKIE)?.value;
  if (cur && /^[A-Za-z0-9_-]{16,64}$/.test(cur)) return cur;
  const id = randomBytes(18).toString('base64url');
  jar.set(DEVICE_COOKIE, id, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 400 * 24 * 3600 });
  return id;
}

async function ipOrNull() {
  const ip = await clientIp();
  return isIP(ip) ? ip : null;
}

export type SignupMethod = 'email' | 'google' | 'apple' | 'other';

/** Record a sign-up attempt. Returns whether it is within the limits and the event id. Throws on a database error (callers fail closed). */
export async function signupAttempt(method: SignupMethod, userId?: string): Promise<{ allowed: boolean; eventId: string | null }> {
  const [ip, device] = await Promise.all([ipOrNull(), deviceId()]);
  const { data, error } = await createServiceClient().rpc('signup_attempt', { p_ip: ip as string, p_device: device, p_method: method, p_user: userId as string });
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  return { allowed: row?.allowed === true, eventId: row?.event_id ?? null };
}

export async function linkSignup(eventId: string, userId: string) {
  const { error } = await createServiceClient().rpc('signup_link_user', { p_event: eventId, p_user: userId });
  if (error) console.error('[signup-guard] link failed', error.message);
}

/**
 * First sign-in through Google/Apple: the account already exists (Auth created it), so the attempt is
 * logged after the fact. Over the limit, the account stays but is flagged (no welcome gift).
 * Only for accounts created in the last 10 minutes that have no sign-up record yet.
 */
export async function noteOAuthSignup(user: { id: string; created_at?: string; app_metadata?: { provider?: string } }) {
  try {
    const created = user.created_at ? Date.parse(user.created_at) : 0;
    if (!created || Date.now() - created > 10 * 60_000) return;
    const db = createServiceClient();
    const { count, error } = await db.from('signup_events').select('id', { count: 'exact', head: true }).eq('user_id', user.id);
    if (error) throw error;
    if ((count ?? 0) > 0) return;
    const p = user.app_metadata?.provider;
    await signupAttempt(p === 'google' || p === 'apple' ? p : p === 'email' ? 'email' : 'other', user.id);
  } catch (e) {
    console.error('[signup-guard] oauth note failed', e instanceof Error ? e.message : e);
  }
}

/** True when this account was opened over the daily limit. */
export async function signupFlagged(userId: string): Promise<boolean> {
  const { data, error } = await createServiceClient().rpc('signup_flagged', { p_user: userId });
  if (error) throw error;
  return data === true;
}
