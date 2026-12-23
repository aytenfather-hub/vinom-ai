import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const calls: { table: string; op: string; args: unknown[] }[] = [];
function chain(table: string): unknown {
  const proxy: unknown = new Proxy({}, {
    get(_t, prop: string) {
      if (prop === 'then') return (res: (v: unknown) => void) => res({ data: null, error: null });
      return (...args: unknown[]) => { calls.push({ table, op: prop, args }); return proxy; };
    },
  });
  return proxy;
}
vi.mock('@/lib/supabase/admin', () => ({ createServiceClient: () => ({ from: (t: string) => chain(t), rpc: async () => ({ data: null, error: null }) }) }));
vi.mock('@/lib/server/gen/agents', () => ({ featureOn: async () => false }));
const stripeMock = vi.hoisted(() => ({ impl: async (..._a: unknown[]): Promise<unknown> => ({}) }));
vi.mock('@/lib/server/billing/stripe', async (orig) => ({
  ...(await orig<typeof import('@/lib/server/billing/stripe')>()),
  stripe: (...a: unknown[]) => stripeMock.impl(...a),
}));

const { checkoutSessionParams, usableCustomer } = await import('@/lib/server/billing/service');
const { packProduct, planProduct } = await import('@/lib/server/billing/catalog');
const { StripeError, BUSINESS_TAX_CODE, PRODUCT_TAX_CODE } = await import('@/lib/server/billing/stripe');

const o = { orderId: 'ord_1', userId: 'u1', email: 'a@example.com', customerId: null, locale: 'en' as const };
const taxOf = (p: NonNullable<ReturnType<typeof planProduct>>) =>
  (checkoutSessionParams(p, o).line_items[0].price_data.product_data as { tax_code: string }).tax_code;

describe('tax code per product (Managed Payments)', () => {
  it('Business plan = AIaaS business use, monthly and yearly', () => {
    expect(BUSINESS_TAX_CODE).toBe('txcd_10105002');
    expect(taxOf(planProduct('business', 'month')!)).toBe('txcd_10105002');
    expect(taxOf(planProduct('business', 'year')!)).toBe('txcd_10105002');
  });
  it('every other plan and every credit pack = AIaaS personal use', () => {
    expect(PRODUCT_TAX_CODE).toBe('txcd_10105001');
    for (const id of ['basic', 'pro', 'ultimate']) for (const iv of ['month', 'year'] as const) expect(taxOf(planProduct(id, iv)!)).toBe('txcd_10105001');
    for (const id of ['pack-100', 'pack-500', 'pack-1500']) expect(taxOf(packProduct(id) as never)).toBe('txcd_10105001');
  });
});

describe('saved Stripe customer from another mode', () => {
  beforeEach(() => { calls.length = 0; });

  it('no saved customer: nothing to check', async () => {
    stripeMock.impl = vi.fn();
    expect(await usableCustomer('u1', null)).toBeNull();
    expect(stripeMock.impl).not.toHaveBeenCalled();
  });
  it('customer exists under this key: kept', async () => {
    stripeMock.impl = async () => ({ id: 'cus_1' });
    expect(await usableCustomer('u1', 'cus_1')).toBe('cus_1');
    expect(calls.length).toBe(0);
  });
  it('test-mode customer under a live key (404): forgotten, checkout uses the email', async () => {
    stripeMock.impl = async () => { throw new StripeError(404, 'resource_missing', 'No such customer: a similar object exists in test mode'); };
    expect(await usableCustomer('u1', 'cus_test')).toBeNull();
    const upd = calls.find((c) => c.table === 'subscriptions' && c.op === 'update');
    expect(upd?.args[0]).toEqual({ stripe_customer_id: null });
    expect(calls.some((c) => c.op === 'eq' && c.args[0] === 'stripe_customer_id' && c.args[1] === 'cus_test')).toBe(true);
  });
  it('deleted customer: forgotten', async () => {
    stripeMock.impl = async () => ({ id: 'cus_1', deleted: true });
    expect(await usableCustomer('u1', 'cus_1')).toBeNull();
  });
  it('Stripe down or other error: the saved id is kept, nothing is changed', async () => {
    stripeMock.impl = async () => { throw new StripeError(500, 'api_error', 'boom'); };
    expect(await usableCustomer('u1', 'cus_1')).toBe('cus_1');
    expect(calls.length).toBe(0);
  });
});

describe('one named test account while the switch is OFF', () => {
  it('the tester row opens checkout for that account only (live key), no admin rights needed', async () => {
    const { paymentsState, paymentTesterFlag } = await import('@/lib/server/billing/stripe');
    vi.stubEnv('STRIPE_SECRET_KEY', 'rk_live_x');
    expect(paymentTesterFlag('u1')).toBe('payments.tester:u1');
    expect(paymentsState(false, { tester: true })).toEqual({ open: true, livemode: true });
    expect(paymentsState(false, { tester: false })).toEqual({ open: false, livemode: true, reason: 'admin_only' });
    expect(paymentsState(false)).toEqual({ open: false, livemode: true, reason: 'admin_only' });
    vi.unstubAllEnvs();
  });
});
