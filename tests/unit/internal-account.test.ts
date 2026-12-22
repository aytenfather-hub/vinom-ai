import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const calls: { fn: string; args: Record<string, unknown> }[] = [];
let rpcResult: { error: { code: string; message: string } | null } = { error: null };
vi.mock('@/lib/supabase/admin', () => ({
  createServiceClient: () => ({
    rpc: async (fn: string, args: Record<string, unknown>) => { calls.push({ fn, args }); return rpcResult; },
    from: () => ({ select: () => ({ eq: () => ({ limit: async () => ({ data: [{ user_id: 'u-owner' }], error: null }) }) }) }),
  }),
}));

const { ensureInternalMonthlyCredits, internalGrantRef, internalUserIds } = await import('@/lib/server/billing/internal');

/** The owner's internal account gets its plan's credits once a month, through the same atomic grant as everyone. */
describe('internal account monthly credits', () => {
  beforeEach(() => { calls.length = 0; rpcResult = { error: null }; });

  it('grants the Business monthly credits once, with a per-month ref', async () => {
    const now = new Date('2026-12-22T18:00:00Z');
    expect(await ensureInternalMonthlyCredits('u-a', 'business', now)).toBe('granted');
    expect(calls).toHaveLength(1);
    expect(calls[0].fn).toBe('grant_credits');
    expect(calls[0].args).toMatchObject({ p_user: 'u-a', p_amount: 12000, p_kind: 'subscription', p_ref: 'internal:u-a:2026-12' });
    // the same month again: no second call (cached), and the database refuses a duplicate ref anyway
    expect(await ensureInternalMonthlyCredits('u-a', 'business', now)).toBe('already');
    expect(calls).toHaveLength(1);
  });

  it('a new month is a new grant', async () => {
    expect(await ensureInternalMonthlyCredits('u-b', 'business', new Date('2026-12-31T23:00:00Z'))).toBe('granted');
    expect(await ensureInternalMonthlyCredits('u-b', 'business', new Date('2027-01-01T00:30:00Z'))).toBe('granted');
    expect(calls.map((c) => c.args.p_ref)).toEqual(['internal:u-b:2026-12', 'internal:u-b:2027-01']);
  });

  it('a duplicate (already granted this month, e.g. by another server) is not an error', async () => {
    rpcResult = { error: { code: '23505', message: 'duplicate key' } };
    expect(await ensureInternalMonthlyCredits('u-c', 'business', new Date('2026-12-22T18:00:00Z'))).toBe('already');
  });

  it('any other database error is thrown', async () => {
    rpcResult = { error: { code: 'XX000', message: 'boom' } };
    await expect(ensureInternalMonthlyCredits('u-d', 'business', new Date('2026-12-22T18:00:00Z'))).rejects.toBeTruthy();
  });

  it('ref format and the internal ids for report filtering', async () => {
    expect(internalGrantRef('x', new Date('2027-03-05T00:00:00Z'))).toBe('internal:x:2027-03');
    expect([...(await internalUserIds())]).toEqual(['u-owner']);
  });
});
