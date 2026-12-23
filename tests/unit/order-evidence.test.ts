import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeSupabase } from './fake-supabase';

/**
 * Dispute evidence: sign-up consent (server-side IP/UA), checkout consent (box required, exact text stored),
 * Managed Payments params + tax code in the Checkout Session, the Stripe receipt on the order record,
 * best-effort first-use attribution, and the evidence PDF.
 */

let fake = fakeSupabase({});
const rpcImpl: { fn?: (name: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }> } = {};
vi.mock('@/lib/supabase/admin', () => ({
  createServiceClient: () => ({
    ...fake.client,
    rpc: (name: string, args: Record<string, unknown>) => {
      fake.rpcs.push({ name, args });
      return rpcImpl.fn ? rpcImpl.fn(name, args) : Promise.resolve({ data: null, error: null });
    },
    auth: { admin: { getUserById: async () => ({ data: { user: { id: 'u1', email: 'buyer@example.com', created_at: '2026-12-01T00:00:00Z' } } }) } },
  }),
}));
vi.mock('@/lib/server/gen/agents', () => ({ featureOn: async () => false }));
// test-mode checkout (Stripe TEST key, payments.live off) is open to admins only: the buyer here is an admin
const viewer = { role: 'admin' };
vi.mock('@/lib/server/session', () => ({ getSessionUser: async () => ({ id: 'u1', email: 'buyer@example.com', role: viewer.role, twoFactorEnabled: false }) }));
vi.mock('@/lib/server/rate-limit', () => ({ rateLimit: async () => true, clientIp: async () => '203.0.113.9' }));
vi.mock('@/lib/server/auth/signup-guard', () => ({ signupAttempt: async () => ({ allowed: true, eventId: 'evt1' }), linkSignup: async () => undefined }));
const signUp = vi.fn(async () => ({ data: { user: { id: 'new-user-1', identities: [{}] }, session: null }, error: null }));
vi.mock('@/lib/supabase/server', () => ({ createUserClient: async () => ({ auth: { signUp } }) }));
const reqHeaders = { current: new Headers() };
vi.mock('next/headers', () => ({ headers: async () => reqHeaders.current }));

import { metaFromHeaders, noteFirstUse, signupConsentText, termsUrlFor } from '@/lib/server/billing/evidence';
import { createCheckout, handleStripeEvent } from '@/lib/server/billing/service';
import { PRODUCT_TAX_CODE, STRIPE_API_VERSION } from '@/lib/server/billing/stripe';
import { CHECKOUT_CONSENT_VERSION, IMMEDIATE_ACCESS_TEXT, checkoutConsentText } from '@/lib/server/billing/catalog';
import { LEGAL_UPDATED } from '@/lib/content/legal-texts.generated';
import { DEMO_EVIDENCE } from '@/lib/server/billing/evidence-demo';
import { renderEvidencePdf } from '@/lib/server/billing/evidence-pdf';

type Call = { url: string; init: RequestInit };
let calls: Call[] = [];
function mockStripe(responder: (url: string, init: RequestInit) => unknown) {
  calls = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(JSON.stringify(responder(url, init)), { status: 200 });
  }));
}

beforeEach(() => {
  fake = fakeSupabase({});
  rpcImpl.fn = undefined;
  vi.stubEnv('STRIPE_SECRET_KEY', 'sk_test_dummy');
  vi.stubEnv('APP_ENV', 'staging');
  vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://staging.example');
  vi.stubEnv('RESEND_API_KEY', '');
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('request meta (IP + user agent) comes from the server-side headers', () => {
  it('takes the first X-Forwarded-For hop and the user agent, trimmed to the column sizes', () => {
    const m = metaFromHeaders(new Headers({ 'x-forwarded-for': ' 198.51.100.7 , 10.0.0.1', 'user-agent': `UA/${'x'.repeat(600)}` }));
    expect(m.ip).toBe('198.51.100.7');
    expect(m.userAgent).toHaveLength(512);
    expect(metaFromHeaders(new Headers({ 'x-real-ip': '192.0.2.1' })).ip).toBe('192.0.2.1');
    expect(metaFromHeaders(new Headers())).toEqual({ ip: null, userAgent: null });
  });
  it('versioned Terms link (the legal pages helper in config/company)', () => {
    expect(termsUrlFor(LEGAL_UPDATED, 'ar')).toMatch(new RegExp(`/ar/legal/terms/v/${LEGAL_UPDATED}$`));
  });
});

describe('sign-up records Terms + Privacy acceptance (append-only evidence)', () => {
  it('email sign-up stores user, version, exact words, IP and UA from the request headers — never from the body', async () => {
    vi.stubEnv('NEXT_PUBLIC_DEMO_MODE', 'false');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://x.supabase.co');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_x');
    reqHeaders.current = new Headers({ 'x-forwarded-for': '203.0.113.50', 'user-agent': 'Mozilla/5.0 TestBrowser' });
    const { POST } = await import('@/app/api/auth/signup/route');
    const body = { name: 'Layla', email: 'layla@example.com', password: 'a-strong-password-1', locale: 'ar', terms: true, ip: '6.6.6.6', userAgent: 'spoofed' };
    const res = await POST(new Request('https://staging.example/api/auth/signup', { method: 'POST', body: JSON.stringify(body) }));
    expect(res.status).toBe(200);
    const rows = fake.tables.legal_consents ?? [];
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      user_id: 'new-user-1', source: 'signup_email', terms_version: LEGAL_UPDATED, privacy_version: LEGAL_UPDATED, locale: 'ar',
      ip: '203.0.113.50', user_agent: 'Mozilla/5.0 TestBrowser', consent_text: signupConsentText('signup_email', 'ar'),
    });
    expect(String(rows[0].consent_text)).not.toMatch(/<terms>|<privacy>/);
    expect(String(rows[0].consent_text)).toContain('شروط الخدمة');
  });
});

const consentBody = (o: Record<string, unknown> = {}) => ({ kind: 'credits', packId: 'pack-500', consent: true, locale: 'en', ...o });

describe('checkout: the immediate-access box is required and its evidence is stored', () => {
  it('test mode (TEST key, switch off): a regular user gets coming_soon, nothing written, Stripe never called', async () => {
    mockStripe(() => ({ id: 'cs_test_x', url: 'https://checkout.stripe.com/c/pay/cs_test_x' }));
    viewer.role = 'user';
    try {
      const { POST } = await import('@/app/api/billing/checkout/route');
      const res = await POST(new Request('https://staging.example/api/billing/checkout', { method: 'POST', body: JSON.stringify(consentBody()) }), {});
      expect(res.status).toBe(503);
      expect((await res.json()).error.code).toBe('coming_soon');
      expect(fake.tables.billing_orders ?? []).toHaveLength(0);
      expect(calls).toHaveLength(0);
    } finally { viewer.role = 'admin'; }
  });
  it('refuses without the box (route and service), nothing written, Stripe never called', async () => {
    mockStripe(() => ({ id: 'cs_test_1', url: 'https://checkout.stripe.com/c/pay/cs_test_1' }));
    const { POST } = await import('@/app/api/billing/checkout/route');
    for (const consent of [false, undefined, 'true']) {
      const res = await POST(new Request('https://staging.example/api/billing/checkout', { method: 'POST', body: JSON.stringify(consentBody({ consent })) }), {});
      expect(res.status).toBe(400);
      expect((await res.json()).error.code).toBe('consent_required');
    }
    const r = await createCheckout({ id: 'u1', email: 'buyer@example.com' }, { ...consentBody(), consent: false } as never);
    expect(r).toMatchObject({ ok: false, code: 'consent_required' });
    expect(fake.tables.billing_orders ?? []).toHaveLength(0);
    expect(calls).toHaveLength(0);
  });

  it('stores order + consent evidence (exact words, ticked, terms version, IP/UA from headers) before opening Managed Payments checkout', async () => {
    mockStripe(() => ({ id: 'cs_test_1', url: 'https://checkout.stripe.com/c/pay/cs_test_1' }));
    const { POST } = await import('@/app/api/billing/checkout/route');
    const res = await POST(
      new Request('https://staging.example/api/billing/checkout', {
        method: 'POST',
        headers: { 'x-forwarded-for': '198.51.100.23, 10.0.0.2', 'user-agent': 'Mozilla/5.0 Checkout' },
        body: JSON.stringify(consentBody({ locale: 'ar', ip: '6.6.6.6' })),
      }),
      {},
    );
    expect(res.status).toBe(200);
    const order = fake.tables.billing_orders![0];
    expect(order).toMatchObject({ user_id: 'u1', kind: 'credits', amount_minor: 2200, immediate_access_consent: true, terms_version: LEGAL_UPDATED, stripe_session_id: 'cs_test_1' });
    expect(fake.tables.order_consents![0]).toMatchObject({
      order_id: order.id, user_id: 'u1', consent_checked: true, consent_text: checkoutConsentText('ar', 'credits'), consent_text_version: CHECKOUT_CONSENT_VERSION,
      locale: 'ar', terms_version: LEGAL_UPDATED, ip: '198.51.100.23', user_agent: 'Mozilla/5.0 Checkout',
    });

    // the Checkout Session: Managed Payments on, tax code on the product, tax-inclusive price, basil API version
    expect(calls).toHaveLength(1);
    const body = decodeURIComponent(String(calls[0].init.body));
    expect(body).toContain('managed_payments[enabled]=true');
    expect(body).toContain(`line_items[0][price_data][product_data][tax_code]=${PRODUCT_TAX_CODE}`);
    expect(PRODUCT_TAX_CODE).toBe('txcd_10105001');
    expect(body).toContain('line_items[0][price_data][unit_amount]=2200');
    expect(body).toContain('line_items[0][price_data][tax_behavior]=inclusive');
    expect(body).not.toContain('automatic_tax');
    expect(STRIPE_API_VERSION).toBe('2025-03-31.basil');
    expect((calls[0].init.headers as Record<string, string>)['Stripe-Version']).toBe(STRIPE_API_VERSION);
  });

  it('subscriptions without the agreement box: refused, nothing is created', async () => {
    mockStripe(() => ({ id: 'cs_test_x', url: 'https://checkout.stripe.com/c/pay/cs_test_x' }));
    const r = await createCheckout({ id: 'u1', email: 'buyer@example.com', role: 'admin' }, { kind: 'subscription', planId: 'pro', interval: 'month', consent: false, locale: 'en' } as never, { ip: '192.0.2.4', userAgent: 'UA' });
    expect(r).toMatchObject({ ok: false, code: 'consent_required' });
    expect(fake.tables.billing_orders ?? []).toHaveLength(0);
    expect(calls).toHaveLength(0);
    const { POST } = await import('@/app/api/billing/checkout/route');
    const res = await POST(new Request('https://staging.example/api/billing/checkout', { method: 'POST', body: JSON.stringify({ kind: 'subscription', planId: 'pro', interval: 'month', locale: 'en' }) }), {});
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe('consent_required');
  });

  it('subscriptions carry the tax code too, and the renewal words are stored with the order', async () => {
    mockStripe(() => ({ id: 'cs_test_2', url: 'https://checkout.stripe.com/c/pay/cs_test_2' }));
    const r = await createCheckout({ id: 'u1', email: 'buyer@example.com', role: 'admin' }, { kind: 'subscription', planId: 'pro', interval: 'month', consent: true, locale: 'en' }, { ip: '192.0.2.4', userAgent: 'UA' });
    expect(r.ok).toBe(true);
    const ev = fake.tables.order_consents![0] as { consent_text: string; consent_text_version: string };
    expect(ev.consent_text).toBe(checkoutConsentText('en', 'subscription'));
    expect(ev.consent_text).toContain('renews and is charged automatically');
    expect(ev.consent_text_version).toBe('checkout-2026-12-24');
    const order = fake.tables.billing_orders![0] as { consent_text: string; consent_at: string; terms_version: string };
    expect(order.consent_text).toBe(`checkout-2026-12-24 | en | ${checkoutConsentText('en', 'subscription')}`);
    expect(order.consent_at).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(order.terms_version).toBe(LEGAL_UPDATED);
    const body = decodeURIComponent(String(calls[0].init.body));
    expect(body).toContain('mode=subscription');
    expect(body).toContain('managed_payments[enabled]=true');
    expect(body).toContain(`line_items[0][price_data][product_data][tax_code]=${PRODUCT_TAX_CODE}`);
    expect(body).toContain('line_items[0][price_data][recurring][interval]=month');
    expect(body).toContain('line_items[0][price_data][tax_behavior]=inclusive');
  });

  it('if the evidence row cannot be written, checkout does not open', async () => {
    mockStripe(() => ({ id: 'cs_test_3', url: 'https://checkout.stripe.com/x' }));
    const from = fake.client.from;
    fake.client.from = ((t: string) => (t === 'order_consents' ? { insert: () => Promise.resolve({ data: null, error: { message: 'denied' } }) } : from(t))) as typeof from;
    await expect(createCheckout({ id: 'u1', email: 'buyer@example.com', role: 'admin' }, consentBody() as never, { ip: null, userAgent: null })).rejects.toBeTruthy();
    expect(calls).toHaveLength(0);
  });
});

describe('webhook: order record links Stripe\'s official receipt, total = what Stripe charged', () => {
  it('credits order: payment_ref + receipt_url on the order, receiptUrl in the record snapshot, our price on the line', async () => {
    fake.tables.billing_orders = [{
      id: '11111111-1111-4111-8111-111111111111', user_id: 'u1', kind: 'credits', pack_id: 'pack-500', credits: 525, amount_minor: 2200, currency: 'USD',
      status: 'pending', livemode: false, consent_at: '2026-12-20T09:00:00Z', terms_version: '2026-12-20', payment_ref: null, receipt_url: null,
    }];
    fake.tables.profiles = [{ user_id: 'u1', display_name: 'Layla', locale: 'en' }];
    const issued: Record<string, unknown>[] = [];
    rpcImpl.fn = async (name, args) => {
      if (name === 'issue_billing_document') {
        issued.push(args);
        return { data: { id: 'doc1', kind: 'invoice', number: 'TEST-VIN-2026-000001', issued_at: '2026-12-20T09:01:00Z', verify_token: 'a'.repeat(36), snapshot: args.p_snapshot }, error: null };
      }
      return { data: 1, error: null };
    };
    mockStripe((url) => (url.includes('/payment_intents/') ? { id: 'pi_1', latest_charge: { id: 'ch_1', created: 1_800_000_000, receipt_url: 'https://pay.stripe.com/receipts/payment/abc', payment_method_details: { card: { brand: 'visa', last4: '4242' } } } } : {}));
    const out = await handleStripeEvent({
      id: 'evt_1', type: 'checkout.session.completed', livemode: false, created: 1,
      data: { object: { id: 'cs_1', mode: 'payment', payment_status: 'paid', payment_intent: 'pi_1', client_reference_id: 'u1', amount_total: 2640, currency: 'usd', metadata: { order_id: '11111111-1111-4111-8111-111111111111' }, customer_details: {} } },
    });
    expect(out).toBe('credits_granted');
    expect(fake.tables.billing_orders[0]).toMatchObject({ status: 'paid', payment_ref: 'pi_1', receipt_url: 'https://pay.stripe.com/receipts/payment/abc' });
    expect(fake.rpcs.find((r) => r.name === 'grant_credits')?.args).toMatchObject({ p_ref: 'pi_1', p_amount: 525 });
    const snap = issued[0].p_snapshot as { total: number; lines: { amount: number }[]; receiptUrl: string };
    expect(snap.receiptUrl).toBe('https://pay.stripe.com/receipts/payment/abc');
    expect(snap.total).toBe(2640); // charged by Stripe, incl. any tax it added
    expect(snap.lines[0].amount).toBe(2200); // our price; no tax line of ours
    expect(JSON.stringify(snap)).not.toMatch(/tax|vat/i);
  });

  it('async_payment_failed marks the pending order failed; nothing is granted', async () => {
    fake.tables.billing_orders = [{ id: 'o-f', user_id: 'u1', status: 'pending', stripe_session_id: 'cs_f', livemode: false }];
    mockStripe(() => ({}));
    const out = await handleStripeEvent({ id: 'evt_f', type: 'checkout.session.async_payment_failed', livemode: false, created: 1, data: { object: { id: 'cs_f', client_reference_id: 'u1', metadata: { order_id: 'o-f' } } } });
    expect(out).toBe('payment_failed');
    expect(fake.tables.billing_orders[0].status).toBe('failed');
    expect(fake.rpcs.find((r) => r.name === 'grant_credits')).toBeUndefined();
    expect(calls).toHaveLength(0);
  });

  it('a subscription session completed but unpaid (delayed method) stays pending', async () => {
    fake.tables.billing_orders = [{ id: 'o-s', user_id: 'u1', kind: 'subscription', status: 'pending', livemode: false }];
    mockStripe(() => ({}));
    const out = await handleStripeEvent({
      id: 'evt_s', type: 'checkout.session.completed', livemode: false, created: 1,
      data: { object: { id: 'cs_s', mode: 'subscription', payment_status: 'unpaid', subscription: 'sub_1', client_reference_id: 'u1', metadata: { order_id: 'o-s' }, customer_details: {} } },
    });
    expect(out).toBe('awaiting_payment');
    expect(fake.tables.billing_orders[0].status).toBe('pending');
  });

  it('invoice.paid (API 2025-03-31.basil shapes): subscription from parent.subscription_details, receipt via invoice_payments', async () => {
    fake.tables.billing_orders = [{ id: 'o-p', user_id: 'u1', kind: 'subscription', plan_id: 'pro', interval: 'month', status: 'paid', livemode: false, payment_ref: null, receipt_url: null, consent_at: '2026-12-20T09:00:00Z', terms_version: '2026-12-20' }];
    fake.tables.subscriptions = [{ user_id: 'u1', plan_id: 'free', stripe_subscription_id: null }];
    fake.tables.profiles = [{ user_id: 'u1', display_name: 'Layla', locale: 'en' }];
    const issued: Record<string, unknown>[] = [];
    rpcImpl.fn = async (name, args) => {
      if (name === 'issue_billing_document') { issued.push(args); return { data: { id: 'doc2', kind: 'invoice', number: 'TEST-VIN-2026-000002', issued_at: '2026-12-20T09:01:00Z', verify_token: 'b'.repeat(36), snapshot: args.p_snapshot }, error: null }; }
      return { data: 1, error: null };
    };
    const meta = { order_id: 'o-p', user_id: 'u1', kind: 'subscription', plan_id: 'pro', interval: 'month' };
    mockStripe((url) => {
      if (url.includes('/invoice_payments')) return { data: [{ id: 'inpay_1', status: 'paid', invoice: 'in_1', payment: { type: 'payment_intent', payment_intent: 'pi_sub' } }] };
      if (url.includes('/payment_intents/pi_sub')) return { id: 'pi_sub', latest_charge: { id: 'ch_sub', receipt_url: 'https://pay.stripe.com/receipts/sub', payment_method_details: { card: { brand: 'visa', last4: '4242' } } } };
      if (url.includes('/subscriptions/sub_1')) return { id: 'sub_1', status: 'active', metadata: meta, customer: 'cus_1', items: { data: [{ current_period_end: 1_900_000_000, price: { unit_amount: 2900, currency: 'usd' } }] } };
      return {};
    });
    const out = await handleStripeEvent({
      id: 'evt_i', type: 'invoice.paid', livemode: false, created: 1,
      data: { object: { id: 'in_1', amount_paid: 2900, currency: 'usd', billing_reason: 'subscription_create', parent: { type: 'subscription_details', subscription_details: { subscription: 'sub_1', metadata: meta } }, lines: { data: [{ period: { start: 1_800_000_000, end: 1_802_592_000 } }] }, status_transitions: { paid_at: 1_800_000_000 } } },
    });
    expect(out).toBe('invoice_paid');
    expect(calls.some((c) => c.url.includes('/invoice_payments') && c.url.includes('invoice=in_1'))).toBe(true);
    expect(fake.tables.subscriptions[0]).toMatchObject({ plan_id: 'pro', stripe_subscription_id: 'sub_1', current_period_end: new Date(1_900_000_000_000).toISOString() });
    expect(fake.tables.billing_orders[0]).toMatchObject({ payment_ref: 'in_1', receipt_url: 'https://pay.stripe.com/receipts/sub' });
    const snap = issued[0].p_snapshot as { receiptUrl: string; payment: { transactionId: string } };
    expect(snap.receiptUrl).toBe('https://pay.stripe.com/receipts/sub');
    expect(snap.payment.transactionId).toBe('pi_sub');
  });

  it('charge.refunded on a plan payment finds its order record through invoice_payments (no charge.invoice in basil)', async () => {
    fake.tables.billing_documents = [{ id: 'doc-in', user_id: 'u1', order_id: 'o-p', kind: 'invoice', stripe_ref: 'in_1', currency: 'USD', number: 'TEST-VIN-2026-000002', issued_at: '2026-12-20T09:01:00Z', snapshot: { lines: [{ description: { en: 'Pro', ar: 'Pro' } }], payment: {} } }];
    fake.tables.profiles = [{ user_id: 'u1', display_name: 'Layla', locale: 'en' }];
    const issued: Record<string, unknown>[] = [];
    rpcImpl.fn = async (name, args) => {
      if (name === 'issue_billing_document') { issued.push(args); return { data: { id: 'doc-cn', kind: 'credit_note', number: 'TEST-VIN-CN-2026-000001', issued_at: '2026-12-21T09:01:00Z', verify_token: 'c'.repeat(36), snapshot: args.p_snapshot }, error: null }; }
      return { data: 1, error: null };
    };
    mockStripe((url) => {
      if (url.includes('/invoice_payments')) return { data: [{ invoice: 'in_1', payment: { type: 'payment_intent', payment_intent: 'pi_sub' } }] };
      if (url.includes('/refunds')) return { data: [{ id: 're_1', status: 'succeeded', amount: 2900, created: 1_800_100_000 }] };
      return {};
    });
    const out = await handleStripeEvent({ id: 'evt_r', type: 'charge.refunded', livemode: false, created: 1, data: { object: { id: 'ch_sub', payment_intent: 'pi_sub' } } });
    expect(out).toBe('credit_notes:1,credits_removed:0'); // no credits ledger row for in_1 in this fixture
    expect(decodeURIComponent(calls.find((c) => c.url.includes('/invoice_payments'))!.url)).toContain('payment[payment_intent]=pi_sub');
    expect(issued[0]).toMatchObject({ p_kind: 'credit_note', p_original: 'doc-in', p_total: 2900 });
  });
});

describe('webhook delivered twice / refunds / disputes', () => {
  const ORDER = '22222222-2222-4222-8222-222222222222';
  const paidCreditsEvent = {
    id: 'evt_dup', type: 'checkout.session.completed', livemode: false, created: 1,
    data: { object: { id: 'cs_dup', mode: 'payment', payment_status: 'paid', payment_intent: 'pi_dup', client_reference_id: 'u1', amount_total: 2640, currency: 'usd', metadata: { order_id: ORDER }, customer_details: {} } },
  };
  function setupCreditsOrder() {
    fake.tables.billing_orders = [{
      id: ORDER, user_id: 'u1', kind: 'credits', pack_id: 'pack-500', credits: 525, amount_minor: 2200, currency: 'USD',
      status: 'pending', livemode: false, consent_at: '2026-12-20T09:00:00Z', terms_version: '2026-12-20', payment_ref: null, receipt_url: null,
    }];
    fake.tables.profiles = [{ user_id: 'u1', display_name: 'Layla', locale: 'en' }];
    // the database as it really behaves: one ledger row per (kind, ref) — a second grant for the same payment is 23505
    const grants = new Set<string>();
    const docs: Record<string, unknown>[] = [];
    rpcImpl.fn = async (name, args) => {
      if (name === 'grant_credits') {
        const key = `${args.p_kind}:${args.p_ref}`;
        if (grants.has(key)) return { data: null, error: { code: '23505', message: 'duplicate key value violates unique constraint "credit_ledger_purchase_once"' } };
        grants.add(key);
        (fake.tables.credit_ledger ??= []).push({ user_id: args.p_user, kind: args.p_kind, amount: args.p_amount, ref: args.p_ref });
        return { data: Number(args.p_amount), error: null };
      }
      if (name === 'issue_billing_document') {
        const doc = { id: `doc${docs.length + 1}`, kind: args.p_kind, number: `TEST-VIN-2026-00000${docs.length + 1}`, issued_at: '2026-12-20T09:01:00Z', verify_token: 'd'.repeat(36), snapshot: args.p_snapshot, user_id: args.p_user, order_id: args.p_order, stripe_ref: args.p_stripe_ref, total_minor: args.p_total, currency: 'USD' };
        docs.push(doc);
        (fake.tables.billing_documents ??= []).push(doc);
        return { data: doc, error: null };
      }
      if (name === 'revoke_purchase_credits') return { data: args.p_amount, error: null };
      return { data: 1, error: null };
    };
    mockStripe((url) => (url.includes('/payment_intents/') ? { id: 'pi_dup', latest_charge: { id: 'ch_dup', receipt_url: 'https://pay.stripe.com/receipts/dup', payment_method_details: { card: { brand: 'visa', last4: '4242' } } } } : url.includes('/refunds') ? { data: [{ id: 're_dup', status: 'succeeded', amount: 1320, created: 1_800_100_000 }] } : {}));
    return docs;
  }

  it('the same checkout.session.completed twice: credits granted once, one order record, no throw (Stripe gets 200 both times)', async () => {
    const docs = setupCreditsOrder();
    expect(await handleStripeEvent(paidCreditsEvent)).toBe('credits_granted');
    await expect(handleStripeEvent(paidCreditsEvent)).resolves.toBeTypeOf('string');
    expect(fake.tables.credit_ledger.filter((r) => r.ref === 'pi_dup')).toHaveLength(1);
    expect(fake.tables.credit_ledger[0]).toMatchObject({ amount: 525, kind: 'purchase' });
    expect(docs.filter((d) => d.kind === 'invoice')).toHaveLength(1);
  });

  it('the same event also arriving as async_payment_succeeded: still one grant', async () => {
    setupCreditsOrder();
    await handleStripeEvent(paidCreditsEvent);
    await handleStripeEvent({ ...paidCreditsEvent, id: 'evt_dup2', type: 'checkout.session.async_payment_succeeded' });
    expect(fake.tables.credit_ledger.filter((r) => r.ref === 'pi_dup')).toHaveLength(1);
  });

  it('a refund takes back the refunded share of the credits (half the money → half the credits), keyed by the refund id', async () => {
    setupCreditsOrder();
    await handleStripeEvent(paidCreditsEvent);
    const out = await handleStripeEvent({ id: 'evt_rf', type: 'charge.refunded', livemode: false, created: 2, data: { object: { id: 'ch_dup', payment_intent: 'pi_dup' } } });
    expect(out).toBe('credit_notes:1,credits_removed:263');
    expect(fake.rpcs.find((r) => r.name === 'revoke_purchase_credits')?.args).toMatchObject({ p_user: 'u1', p_amount: 263, p_ref: 're_dup' });
  });

  it('a new dispute raises one critical admin alert; a lost dispute takes the credits back', async () => {
    setupCreditsOrder();
    await handleStripeEvent(paidCreditsEvent);
    const dispute = { id: 'du_1', payment_intent: 'pi_dup', amount: 2640, currency: 'usd', reason: 'fraudulent', status: 'needs_response' };
    expect(await handleStripeEvent({ id: 'evt_d1', type: 'charge.dispute.created', livemode: false, created: 3, data: { object: dispute } })).toBe('dispute_alerted');
    const alert = fake.rpcs.find((r) => r.name === 'raise_admin_alert')!.args;
    expect(alert).toMatchObject({ p_kind: 'payment_dispute', p_severity: 'critical', p_dedupe: 'dispute:du_1:created' });
    const out = await handleStripeEvent({ id: 'evt_d2', type: 'charge.dispute.closed', livemode: false, created: 4, data: { object: { ...dispute, status: 'lost' } } });
    expect(out).toBe('dispute_lost,credits_removed:525');
    expect(fake.rpcs.filter((r) => r.name === 'revoke_purchase_credits').at(-1)?.args).toMatchObject({ p_ref: 'du_1', p_amount: 525 });
  });

  it('a Stripe test event (session without our order id) gets 200 "not_ours" and never touches the database', async () => {
    const before = fake.queries.length;
    for (const type of ['checkout.session.completed', 'checkout.session.async_payment_succeeded', 'checkout.session.async_payment_failed', 'checkout.session.expired']) {
      expect(await handleStripeEvent({ id: 'evt_t', type, livemode: false, created: 1, data: { object: { id: 'cs_test_fixture', mode: 'payment', payment_status: 'paid', metadata: {} } } })).toBe('not_ours');
    }
    expect(fake.queries.length).toBe(before);
    expect(fake.rpcs).toHaveLength(0);
  });

  it('a won dispute only closes the alert loop: nothing removed', async () => {
    setupCreditsOrder();
    await handleStripeEvent(paidCreditsEvent);
    const out = await handleStripeEvent({ id: 'evt_d3', type: 'charge.dispute.closed', livemode: false, created: 4, data: { object: { id: 'du_2', payment_intent: 'pi_dup', amount: 2640, currency: 'usd', status: 'won' } } });
    expect(out).toBe('dispute_closed:won');
    expect(fake.rpcs.find((r) => r.name === 'revoke_purchase_credits')).toBeUndefined();
  });
});

describe('first-use attribution is best-effort', () => {
  it('calls record_order_first_use for the user', async () => {
    await noteFirstUse('u1');
    expect(fake.rpcs).toEqual([{ name: 'record_order_first_use', args: { p_user: 'u1' } }]);
  });
  it('never throws into the generation path: rpc error, rejected promise, thrown client', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    rpcImpl.fn = async () => ({ data: null, error: { message: 'function does not exist' } });
    await expect(noteFirstUse('u1')).resolves.toBeUndefined();
    rpcImpl.fn = () => Promise.reject(new Error('network down'));
    await expect(noteFirstUse('u1')).resolves.toBeUndefined();
    rpcImpl.fn = () => { throw new Error('sync throw'); };
    await expect(noteFirstUse('u1')).resolves.toBeUndefined();
    await expect(noteFirstUse(null)).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});

describe('evidence PDF', () => {
  const OUT = process.env.BILLING_PDF_OUT || path.join(os.tmpdir(), 'vinom-billing-pdf');
  const hasPdftotext = (() => { try { execFileSync('pdftotext', ['-v'], { stdio: 'ignore' }); return true; } catch { return false; } })();

  it('renders the full evidence (order, consent text, IP/UA, terms link, first use, receipt)', async () => {
    for (const [ev, name] of [[DEMO_EVIDENCE[0], 'sample-evidence.pdf'], [DEMO_EVIDENCE[1], 'sample-evidence-ar-consent.pdf']] as const) {
      const bytes = await renderEvidencePdf(ev, { generatedAt: '2026-12-21T10:00:00Z', generatedBy: 'admin@vinomai.com' });
      expect(Buffer.from(bytes.slice(0, 5)).toString('latin1')).toBe('%PDF-');
      fs.mkdirSync(OUT, { recursive: true });
      const file = path.join(OUT, name);
      fs.writeFileSync(file, bytes);
      const raw = Buffer.from(bytes).toString('latin1');
      expect(raw).toContain(`/URI (${ev.order.termsUrl})`);
      if (!hasPdftotext) continue;
      const t = execFileSync('pdftotext', ['-layout', file, '-'], { encoding: 'utf8' });
      expect(t).toContain('Order evidence');
      expect(t).toContain(ev.order.id);
      expect(t).toContain(ev.consent!.ip!);
      expect(t).toContain('Yes — the order cannot be placed without it');
      expect(t).toContain(ev.order.stripeSessionId!);
      if (ev.consent!.locale === 'en') {
        expect(t.replace(/\s+/g, ' ')).toContain(IMMEDIATE_ACCESS_TEXT.en);
        expect(t).toContain('First used');
        expect(t).toContain(ev.firstUse!.generationId);
      } else {
        expect(t).toContain('English translation');
        expect(t).toContain('have not been used yet');
      }
    }
  });
});
