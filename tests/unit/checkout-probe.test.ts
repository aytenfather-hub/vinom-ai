import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Stripe error logging (every field Stripe sends, nothing secret) and the start-up checkout probe:
 * test keys only, once per build in its first 20 minutes, the exact buyer request, sessions expired at once,
 * and a one-setting-at-a-time search when a kind fails.
 */
const fsState = { buildAtMs: 0, readable: true };
vi.mock('node:fs', async (orig) => {
  const real = await orig<typeof import('node:fs')>();
  return {
    ...real,
    readFileSync: (f: string, enc?: string) => (String(f).endsWith('BUILD_ID') ? (fsState.readable ? 'build123\n' : (() => { throw new Error('ENOENT'); })()) : real.readFileSync(f, enc as BufferEncoding)),
    statSync: (f: string) => (String(f).endsWith('BUILD_ID') ? { mtimeMs: fsState.buildAtMs } : real.statSync(f)),
  };
});
vi.mock('@/lib/supabase/admin', () => ({ createServiceClient: () => ({}) }));
vi.mock('@/lib/server/gen/agents', () => ({ featureOn: async () => false }));

import { describeStripeError, redactStripeText, stripe, StripeError } from '@/lib/server/billing/stripe';
import { runCheckoutProbe, PROBE_VARIANTS } from '@/lib/server/billing/checkout-probe';
import { checkoutSessionParams } from '@/lib/server/billing/service';
import { packProduct } from '@/lib/server/billing/catalog';

type Call = { url: string; body: URLSearchParams; idem: string | null };
let calls: Call[] = [];
const stripeErr = (status: number, error: Record<string, string>) =>
  new Response(JSON.stringify({ error }), { status, headers: { 'request-id': 'req_TEST123', 'content-type': 'application/json' } });

beforeEach(() => {
  calls = [];
  vi.stubEnv('STRIPE_SECRET_KEY', 'rk_test_dummy');
  vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://vinomai.com');
  fsState.buildAtMs = Date.now() - 60_000;
  fsState.readable = true;
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function stubStripe(answer: (c: Call) => Response) {
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
    const c = { url, body: new URLSearchParams(String(init.body ?? '')), idem: new Headers(init.headers).get('idempotency-key') };
    calls.push(c);
    return answer(c);
  }));
}

describe('Stripe error detail', () => {
  it('keeps type, code, param, message and request id', async () => {
    stubStripe(() => stripeErr(400, { type: 'invalid_request_error', param: 'custom_text', message: 'custom_text is not supported with managed_payments.' }));
    const e = await stripe('POST', '/checkout/sessions', { mode: 'payment' }).catch((x) => x);
    expect(e).toBeInstanceOf(StripeError);
    expect(e.detail).toMatchObject({ type: 'invalid_request_error', param: 'custom_text', requestId: 'req_TEST123' });
    expect(describeStripeError(e)).toBe('status=400 type=invalid_request_error code=- param=custom_text request_id=req_TEST123 message="custom_text is not supported with managed_payments."');
  });
  it('never logs a key, webhook secret or email address', () => {
    const s = redactStripeText('Invalid API Key provided: rk_test_51Abc****wxyz for buyer@example.com, whsec_abc123 sk_live_XYZ');
    expect(s).not.toMatch(/51Abc|wxyz|buyer@|abc123|XYZ/);
    expect(s).toContain('rk_test_[redacted]');
    expect(s).toContain('[email]');
  });
});

describe('checkout probe', () => {
  it('opens each kind once with the buyer request, then expires it', async () => {
    stubStripe((c) => (c.url.endsWith('/expire') ? new Response('{}') : new Response(JSON.stringify({ id: 'cs_test_1', url: 'https://checkout.stripe.com/c/pay/cs_test_1' }))));
    const lines: string[] = [];
    expect(await runCheckoutProbe((l) => lines.push(l))).toBe('done');
    expect(lines).toEqual([
      '[checkout-probe] credits/pack-500 OK opens=checkout.stripe.com',
      '[checkout-probe] subscription/basic/month OK opens=checkout.stripe.com',
      '[checkout-probe] subscription/ultimate/year OK opens=checkout.stripe.com',
    ]);
    const creates = calls.filter((c) => c.url.endsWith('/checkout/sessions'));
    expect(creates).toHaveLength(3);
    expect(calls.filter((c) => c.url.endsWith('/expire'))).toHaveLength(3);
    // same request a buyer's click sends (Managed Payments on, server price, https://vinomai.com return links)
    const year = creates[2].body;
    expect(year.get('mode')).toBe('subscription');
    expect(year.get('managed_payments[enabled]')).toBe('true');
    expect(year.get('line_items[0][price_data][unit_amount]')).toBe('75600');
    expect(year.get('line_items[0][price_data][recurring][interval]')).toBe('year');
    expect(year.get('success_url')).toMatch(/^https:\/\/vinomai\.com\/en\/app\/settings\/billing\?checkout=success/);
    // tied to the build: a restart replays the same idempotency keys instead of opening new sessions
    expect(creates.map((c) => c.idem)).toEqual(['probe:build123:credits/pack-500', 'probe:build123:subscription/basic/month', 'probe:build123:subscription/ultimate/year']);
    const expiresAt = Number(creates[0].body.get('expires_at'));
    expect(expiresAt * 1000).toBeGreaterThan(Date.now() + 30 * 60 * 1000); // Stripe needs at least 30 minutes
  });

  it('never sends custom_text (Stripe: "You cannot use custom_text with Managed Payments.")', async () => {
    stubStripe((c) => (c.url.endsWith('/expire') ? new Response('{}') : new Response(JSON.stringify({ id: 'cs_test_3', url: 'https://checkout.stripe.com/c/pay/cs_test_3' }))));
    await runCheckoutProbe(() => {});
    const creates = calls.filter((c) => c.url.endsWith('/checkout/sessions'));
    expect(creates).toHaveLength(3);
    for (const c of creates) {
      expect([...c.body.keys()].filter((k) => k.startsWith('custom_text'))).toEqual([]);
      expect(c.body.get('managed_payments[enabled]')).toBe('true');
    }
  });

  it('when a kind fails, logs the full error and which single setting lets it open', async () => {
    stubStripe((c) => {
      if (c.url.endsWith('/expire')) return new Response('{}');
      if (c.body.has('billing_address_collection')) return stripeErr(400, { type: 'invalid_request_error', message: 'You cannot use billing_address_collection with Managed Payments.' });
      return new Response(JSON.stringify({ id: 'cs_test_2', url: 'https://checkout.stripe.com/c/pay/cs_test_2' }));
    });
    const lines: string[] = [];
    await runCheckoutProbe((l) => lines.push(l));
    expect(lines[0]).toBe('[checkout-probe] credits/pack-500 FAILED status=400 type=invalid_request_error code=- param=- request_id=req_TEST123 message="You cannot use billing_address_collection with Managed Payments."');
    expect(lines[1]).toBe('[checkout-probe] credits/pack-500 opens when leaving out: billing_address_collection');
    expect(lines).toHaveLength(6);
    // every variant really leaves its setting out
    const params = checkoutSessionParams(packProduct('pack-500')!, { orderId: 'o', userId: 'u', email: 'e@x.co', customerId: null, locale: 'en' });
    for (const v of PROBE_VARIANTS) expect(JSON.stringify(v.drop(params as never))).not.toBe(JSON.stringify(params));
  });

  it('never runs with a live key, on an old build, or without a build id', async () => {
    stubStripe(() => new Response('{}'));
    vi.stubEnv('STRIPE_SECRET_KEY', 'rk_live_dummy');
    expect(await runCheckoutProbe(() => {})).toBe('skipped');
    vi.stubEnv('STRIPE_SECRET_KEY', 'rk_test_dummy');
    fsState.buildAtMs = Date.now() - 21 * 60 * 1000;
    expect(await runCheckoutProbe(() => {})).toBe('skipped');
    fsState.buildAtMs = Date.now();
    fsState.readable = false;
    expect(await runCheckoutProbe(() => {})).toBe('skipped');
    expect(calls).toHaveLength(0);
  });

  it('a restart after the first run (idempotency conflict) is reported as already probed', async () => {
    stubStripe(() => stripeErr(400, { type: 'idempotency_error', message: 'Keys for idempotent requests can only be used with the same parameters' }));
    const lines: string[] = [];
    await runCheckoutProbe((l) => lines.push(l));
    expect(lines[0]).toBe('[checkout-probe] credits/pack-500 skipped: already probed for this build');
    expect(calls).toHaveLength(3);
  });
});
