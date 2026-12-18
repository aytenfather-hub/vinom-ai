import { z } from 'zod';
import { fail, latency, ok, readJson, withUser } from '@/lib/server/http';
import { getDb } from '@/lib/server/db';
import { extrasFor, invalid, newRecoveryCodes, newTotpSecret, sha256, summaryFor } from '@/lib/server/settings';
import { totpCodeSchema } from '@/components/settings/schemas';
import { isRealData } from '@/lib/env';
import { getRealAuth } from '@/lib/server/auth/real';
import { deleteRecoveryCodes, issueRecoveryCodes, verifiedTotp, verifyTotp } from '@/lib/server/auth/mfa';
import { realSettingsSummary } from '@/lib/server/auth/settings-real';
import { rateLimit } from '@/lib/server/rate-limit';

const body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('setup') }),
  z.object({ action: z.literal('verify'), code: totpCodeSchema }),
  z.object({ action: z.literal('disable'), code: totpCodeSchema }),
  z.object({ action: z.literal('regenerate'), code: totpCodeSchema }),
]);

/**
 * POST { action } — TOTP two-factor.
 * Real accounts: Supabase Auth MFA (the authenticator app's factor lives in Supabase) plus our own
 * one-time recovery codes (scrypt hashes, server only). Every action after setup needs a valid code.
 * Demo:
 *  setup → new secret + otpauth URI (QR is drawn client-side); verify { code } → enables 2FA, returns recovery codes ONCE;
 *  regenerate { code } → new recovery codes; disable { code }.
 * any 6-digit code is accepted.
 */
export const POST = withUser(async (user, req) => {
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return invalid(parsed.error);
  if (isRealData()) return realTwoFactor(parsed.data);
  await latency(300, 700);
  const row = getDb().users.get(user.id);
  if (!row) return fail(404, 'not_found');
  const x = extrasFor(user.id);
  const d = parsed.data;
  if (d.action === 'setup') {
    if (row.twoFactorEnabled) return fail(409, 'already_enabled', 'twoFactorOn');
    x.totpPending = newTotpSecret();
    const label = encodeURIComponent(`VINOM AI:${row.email}`);
    return ok({ secret: x.totpPending, uri: `otpauth://totp/${label}?secret=${x.totpPending}&issuer=VINOM%20AI&algorithm=SHA1&digits=6&period=30` });
  }
  if (d.action === 'verify') {
    if (!x.totpPending) return fail(400, 'invalid', 'setupFirst');
    x.totpSecret = x.totpPending;
    delete x.totpPending;
    row.twoFactorEnabled = true;
    const codes = newRecoveryCodes();
    x.recoveryCodeHashes = codes.map(sha256);
    return ok({ recoveryCodes: codes, settings: summaryFor(row) });
  }
  if (!row.twoFactorEnabled) return fail(400, 'invalid', 'twoFactorOff');
  if (d.action === 'regenerate') {
    const codes = newRecoveryCodes();
    x.recoveryCodeHashes = codes.map(sha256);
    return ok({ recoveryCodes: codes, settings: summaryFor(row) });
  }
  row.twoFactorEnabled = false;
  delete x.totpSecret;
  x.recoveryCodeHashes = [];
  return ok({ settings: summaryFor(row) });
}, { real: true });

async function realTwoFactor(d: z.infer<typeof body>) {
  const a = await getRealAuth();
  if (!a?.profile) return fail(401, 'unauthorized', 'Sign in required');
  const { sb, user, profile } = a;
  const verified = verifiedTotp(user);

  if (d.action === 'setup') {
    if (verified) return fail(409, 'already_enabled', 'twoFactorOn');
    // drop half-finished setups, then start a new one
    for (const f of user.factors ?? []) if (f.status !== 'verified') await sb.auth.mfa.unenroll({ factorId: f.id });
    const { data, error } = await sb.auth.mfa.enroll({ factorType: 'totp', issuer: 'VINOM AI', friendlyName: `VINOM AI ${Date.now().toString(36)}` });
    if (error || !data) throw error ?? new Error('enroll failed');
    return ok({ secret: data.totp.secret, uri: data.totp.uri });
  }

  if (!(await rateLimit('mfa:user', user.id))) return fail(429, 'rate_limited', 'tooManyTries');

  if (d.action === 'verify') {
    if (verified) return fail(409, 'already_enabled', 'twoFactorOn');
    const pending = (user.factors ?? []).filter((f) => f.factor_type === 'totp' && f.status !== 'verified').sort((x, y) => y.created_at.localeCompare(x.created_at))[0];
    if (!pending) return fail(400, 'invalid', 'setupFirst');
    if (!(await verifyTotp(sb, pending.id, d.code))) return fail(400, 'invalid_code', 'wrongCode');
    const recoveryCodes = await issueRecoveryCodes(user.id);
    return ok({ recoveryCodes, settings: await realSettingsSummary(user, profile, { twoFactorEnabled: true }) });
  }

  if (!verified) return fail(400, 'invalid', 'twoFactorOff');
  if (!(await verifyTotp(sb, verified.id, d.code))) return fail(400, 'invalid_code', 'wrongCode');

  if (d.action === 'regenerate') {
    const recoveryCodes = await issueRecoveryCodes(user.id);
    return ok({ recoveryCodes, settings: await realSettingsSummary(user, profile) });
  }

  const { error } = await sb.auth.mfa.unenroll({ factorId: verified.id });
  if (error) throw error;
  await deleteRecoveryCodes(user.id);
  return ok({ settings: await realSettingsSummary(user, profile, { twoFactorEnabled: false }) });
}
