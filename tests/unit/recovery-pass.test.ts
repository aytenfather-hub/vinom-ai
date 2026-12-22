import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
process.env.SESSION_SECRET = 'unit-test-secret';
const { checkRecoveryPass, makeRecoveryPass, RECOVERY_MAX_AGE_SEC } = await import('@/lib/server/auth/recovery-pass');

/** Proof of an opened reset link: Supabase marks that session "otp", so the reset route relies on this pass. */
describe('recovery pass', () => {
  const now = 1_800_000_000;
  const uid = '949837ec-694e-418e-936f-a9db2a97b088';
  it('accepts its own pass for the same user within the hour', () => {
    expect(checkRecoveryPass(makeRecoveryPass(uid, now), uid, now + 60)).toBe(true);
  });
  it('refuses it after an hour', () => {
    expect(checkRecoveryPass(makeRecoveryPass(uid, now), uid, now + RECOVERY_MAX_AGE_SEC + 1)).toBe(false);
  });
  it('refuses it for another user', () => {
    expect(checkRecoveryPass(makeRecoveryPass(uid, now), '00000000-0000-0000-0000-000000000000', now)).toBe(false);
  });
  it('refuses a forged or edited pass', () => {
    const p = makeRecoveryPass(uid, now);
    const [u, exp, sig] = p.split('.');
    expect(checkRecoveryPass(`${u}.${Number(exp) + 99999}.${sig}`, uid, now)).toBe(false);
    expect(checkRecoveryPass(`${u}.${exp}.AAAA`, uid, now)).toBe(false);
    expect(checkRecoveryPass('', uid, now)).toBe(false);
    expect(checkRecoveryPass(undefined, uid, now)).toBe(false);
  });
});
