import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

/** Records every Supabase call; every chain ends in { data: null, error: null }. */
const calls: { table?: string; rpc?: string; op: string; args: unknown[] }[] = [];
function chain(table: string): unknown {
  const p: Record<string, unknown> = {};
  const proxy: unknown = new Proxy(p, {
    get(_t, prop: string) {
      if (prop === 'then') return (res: (v: unknown) => void) => res({ data: null, error: null });
      return (...args: unknown[]) => { calls.push({ table, op: prop, args }); return proxy; };
    },
  });
  return proxy;
}
vi.mock('@/lib/supabase/admin', () => ({
  createServiceClient: () => ({
    from: (t: string) => chain(t),
    rpc: (name: string, args: unknown) => { calls.push({ rpc: name, op: 'rpc', args: [args] }); return Promise.resolve({ data: null, error: null }); },
  }),
}));
const subscription = { id: 'sub_1', status: 'past_due', metadata: { user_id: 'u1', plan_id: 'basic', interval: 'month' }, items: { data: [{ current_period_end: 1_900_000_000, price: {} }] } };
vi.mock('@/lib/server/billing/stripe', async (orig) => ({
  ...(await orig<typeof import('@/lib/server/billing/stripe')>()),
  stripe: vi.fn(async () => subscription),
}));
vi.mock('@/lib/server/gen/agents', () => ({ featureOn: async () => false }));

const { handleStripeEvent } = await import('@/lib/server/billing/service');

const failedInvoice = (attempt: number) => ({
  id: 'evt_1', type: 'invoice.payment_failed', livemode: false,
  data: { object: { id: 'in_1', attempt_count: attempt, amount_due: 900, currency: 'usd', billing_reason: 'subscription_cycle', parent: { subscription_details: { subscription: 'sub_1', metadata: { user_id: 'u1' } } } } },
});

describe('invoice.payment_failed', () => {
  beforeEach(() => { calls.length = 0; });

  it('marks the subscription past_due and logs one admin alert per invoice attempt', async () => {
    const r = await handleStripeEvent(failedInvoice(2) as never);
    expect(r).toBe('payment_failed_marked');
    const marked = calls.find((c) => c.table === 'subscriptions' && c.op === 'update' && (c.args[0] as { status?: string }).status === 'past_due' && Object.keys(c.args[0] as object).length === 1);
    expect(marked).toBeTruthy();
    const alert = calls.find((c) => c.rpc === 'raise_admin_alert');
    expect(alert).toBeTruthy();
    const a = alert!.args[0] as { p_kind: string; p_dedupe: string };
    expect(a.p_kind).toBe('payment_failed');
    expect(a.p_dedupe).toBe('payment_failed:in_1:2');
    // no credits are granted for a failed invoice
    expect(calls.some((c) => c.rpc === 'grant_credits')).toBe(false);
  });

  it('ignores an invoice that is not for a subscription', async () => {
    const ev = { id: 'evt_2', type: 'invoice.payment_failed', livemode: false, data: { object: { id: 'in_2', attempt_count: 1 } } };
    expect(await handleStripeEvent(ev as never)).toBe('ignored');
    expect(calls.length).toBe(0);
  });
});
