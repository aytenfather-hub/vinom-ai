import 'server-only';
import type { SupabaseClient, User as AuthUser } from '@supabase/supabase-js';
import { createServiceClient } from '@/lib/supabase/admin';
import type { Database } from '@/lib/supabase/types';
import { hashPassword, newRecoveryCodes, verifyPassword } from '@/lib/server/settings';

type Sb = SupabaseClient<Database>;

/** The user's verified authenticator app (TOTP) factor, if any. Read from a validated getUser() result. */
export const verifiedTotp = (u: AuthUser) => (u.factors ?? []).find((f) => f.factor_type === 'totp' && f.status === 'verified') ?? null;

/** Assurance level of the current token: 'aal2' only after a 6-digit code (or a fresh enrolment) in this session. */
export async function currentAal(sb: Sb): Promise<string | null> {
  const { data } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
  return data?.currentLevel ?? null;
}

/** Signed in with a password (or Google) but the account has 2FA and no code was entered yet. */
export const isMfaPending = (u: AuthUser, aal: string | null) => Boolean(verifiedTotp(u)) && aal !== 'aal2';

/** Checks a 6-digit code against the user's verified factor; on success the session becomes aal2. */
export async function verifyTotp(sb: Sb, factorId: string, code: string) {
  const { error } = await sb.auth.mfa.challengeAndVerify({ factorId, code });
  if (error) console.warn('[mfa] code refused', error.code);
  return !error;
}

// ---------------------------------------------------------------- recovery codes (server only)
const normalize = (code: string) => code.trim().toLowerCase().replace(/[^0-9a-z]/g, '');

/** Replaces the user's recovery codes; the plain codes are returned once and only hashes are stored. */
export async function issueRecoveryCodes(userId: string): Promise<string[]> {
  const db = createServiceClient();
  const codes = newRecoveryCodes();
  const { error: delErr } = await db.from('mfa_recovery_codes').delete().eq('user_id', userId);
  if (delErr) throw delErr;
  const { error } = await db.from('mfa_recovery_codes').insert(codes.map((c) => ({ user_id: userId, code_hash: hashPassword(normalize(c)) })));
  if (error) throw error;
  return codes;
}

export async function recoveryCodesLeft(userId: string): Promise<number> {
  const { count } = await createServiceClient().from('mfa_recovery_codes').select('id', { count: 'exact', head: true }).eq('user_id', userId).is('used_at', null);
  return count ?? 0;
}

export async function deleteRecoveryCodes(userId: string) {
  const { error } = await createServiceClient().from('mfa_recovery_codes').delete().eq('user_id', userId);
  if (error) throw error;
}

/** Marks one matching unused code as used. Returns false for a wrong or already-used code. */
export async function consumeRecoveryCode(userId: string, input: string): Promise<boolean> {
  const code = normalize(input);
  if (code.length !== 10) return false;
  const db = createServiceClient();
  const { data, error } = await db.from('mfa_recovery_codes').select('id, code_hash').eq('user_id', userId).is('used_at', null);
  if (error) throw error;
  const hit = (data ?? []).find((r) => verifyPassword(code, r.code_hash));
  if (!hit) return false;
  // used_at is null in the filter, so two requests with the same code cannot both succeed
  const { data: used } = await db.from('mfa_recovery_codes').update({ used_at: new Date().toISOString() }).eq('id', hit.id).is('used_at', null).select('id');
  return (used?.length ?? 0) === 1;
}
