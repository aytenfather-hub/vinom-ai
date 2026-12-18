import { z } from 'zod';
import { fail, latency, ok, readJson, withUser } from '@/lib/server/http';
import { getDb } from '@/lib/server/db';
import { extrasFor, invalid, newRecoveryCodes, newTotpSecret, sha256, summaryFor } from '@/lib/server/settings';
import { totpCodeSchema } from '@/components/settings/schemas';

const body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('setup') }),
  z.object({ action: z.literal('verify'), code: totpCodeSchema }),
  z.object({ action: z.literal('disable'), code: totpCodeSchema }),
  z.object({ action: z.literal('regenerate'), code: totpCodeSchema }),
]);

/**
 * POST { action } — TOTP two-factor (demo).
 *  setup → new secret + otpauth URI (QR is drawn client-side); verify { code } → enables 2FA, returns recovery codes ONCE;
 *  regenerate { code } → new recovery codes; disable { code }.
 * Demo: any 6-digit code is accepted (no real authenticator check in Phase 1).
 */
export const POST = withUser(async (user, req) => {
  await latency(300, 700);
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return invalid(parsed.error);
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
});
