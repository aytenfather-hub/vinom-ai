import 'server-only';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { serverSecret } from '@/lib/env';

/**
 * Proof that this browser opened an emailed password-reset link, for one hour.
 *
 * Supabase marks the session from a reset link (verifyOtp, type "recovery") with the login method "otp", not
 * "recovery", so the reset route could not tell it apart and refused every reset as "expired". The callback sets
 * this cookie only after verifyOtp succeeds for type=recovery: only someone holding the emailed link gets it.
 * Signed with a key derived from the server secret (never sent anywhere), bound to the user id and an expiry.
 */
export const RECOVERY_COOKIE = 'vinom_recovery';
export const RECOVERY_MAX_AGE_SEC = 60 * 60;

const key = () => createHash('sha256').update('vinom-recovery-pass:' + (process.env.SESSION_SECRET || serverSecret('SUPABASE_SECRET_KEY', 'supabase'))).digest();
const mac = (v: string) => createHmac('sha256', key()).update(v).digest('base64url');

export function makeRecoveryPass(userId: string, nowSec = Math.floor(Date.now() / 1000)): string {
  const v = `${userId}.${nowSec + RECOVERY_MAX_AGE_SEC}`;
  return `${v}.${mac(v)}`;
}

export function checkRecoveryPass(raw: string | undefined | null, userId: string, nowSec = Math.floor(Date.now() / 1000)): boolean {
  if (!raw || !userId) return false;
  const i = raw.lastIndexOf('.');
  if (i < 0) return false;
  const v = raw.slice(0, i);
  const sig = Buffer.from(raw.slice(i + 1));
  const want = Buffer.from(mac(v));
  if (sig.length !== want.length || !timingSafeEqual(sig, want)) return false;
  const [uid, exp] = v.split('.');
  return uid === userId && Number(exp) > nowSec;
}
