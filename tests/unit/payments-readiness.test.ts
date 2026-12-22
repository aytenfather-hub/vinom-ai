import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/server/gen/agents', () => ({ featureOn: vi.fn(async () => false) }));

const SECRET = 'sk_test_51SuperSecretValueThatMustNeverLeak';
const WHSEC = 'whsec_AnotherSecretThatMustNeverLeak';

// never reach the real Stripe from unit tests
let stripeReply: (url: string, init: RequestInit) => Response = () => { throw new Error('network blocked in tests'); };
const seen: { url: string; headers: Record<string, string> }[] = [];
beforeEach(() => {
  seen.length = 0;
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => { seen.push({ url, headers: init.headers as Record<string, string> }); return stripeReply(url, init); }));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  stripeReply = () => { throw new Error('network blocked in tests'); };
});
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const BASIL_EVENTS = ['checkout.session.completed', 'checkout.session.async_payment_succeeded', 'checkout.session.async_payment_failed'];

describe('payments readiness (names only, never values)', () => {
  it('lists the missing setting names when nothing is set', async () => {
    vi.stubEnv('STRIPE_SECRET_KEY', '');
    vi.stubEnv('STRIPE_WEBHOOK_SECRET', '');
    const { paymentsReadiness } = await import('@/lib/server/billing/readiness');
    const r = await paymentsReadiness();
    expect(r.ready).toBe(false);
    const missing = r.checks.filter((c) => c.state === 'missing').flatMap((c) => c.env ?? []);
    expect(missing).toEqual(expect.arrayContaining(['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET']));
    expect(r.checks.find((c) => c.id === 'stripe_key')?.detail?.mode).toBe('none');
  });

  it('reports a test key as "test" and never returns any part of a secret', async () => {
    vi.stubEnv('STRIPE_SECRET_KEY', SECRET);
    vi.stubEnv('STRIPE_WEBHOOK_SECRET', WHSEC);
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://staging.example');
    const { paymentsReadiness } = await import('@/lib/server/billing/readiness');
    const r = await paymentsReadiness();
    const json = JSON.stringify(r);
    expect(json).not.toContain('SuperSecret');
    expect(json).not.toContain('AnotherSecret');
    expect(json).not.toContain('sk_test_5');
    expect(r.checks.find((c) => c.id === 'stripe_key')).toMatchObject({ state: 'ok', detail: { mode: 'test' } });
    expect(r.webhookUrl).toBe('https://staging.example/api/billing/webhook');
    expect(r.required).toEqual(['checkout.session.completed', 'checkout.session.async_payment_succeeded', 'checkout.session.async_payment_failed']);
  });

  it('flags a live key on a site that is not production', async () => {
    vi.stubEnv('STRIPE_SECRET_KEY', 'sk_live_xxx');
    vi.stubEnv('APP_ENV', 'staging');
    const { paymentsReadiness } = await import('@/lib/server/billing/readiness');
    const r = await paymentsReadiness();
    expect(r.checks.find((c) => c.id === 'live_key_off_production')?.state).toBe('warn');
  });

  it('every event the webhook handles is listed for the Stripe endpoint', async () => {
    const { WEBHOOK_EVENTS } = await import('@/lib/server/billing/readiness');
    const fs = await import('node:fs');
    const src = fs.readFileSync('lib/server/billing/service.ts', 'utf8');
    const handled = [...src.matchAll(/case '([a-z_.]+)':/g)].map((m) => m[1]);
    expect([...WEBHOOK_EVENTS].sort()).toEqual([...new Set(handled)].sort());
  });
});

describe('live check with Stripe (key accepted, webhook endpoint, API version, events)', () => {
  const endpoint = (o: Record<string, unknown> = {}) => ({ id: 'we_1', url: 'https://staging.example/api/billing/webhook', status: 'enabled', api_version: '2025-08-27.basil', livemode: false, enabled_events: BASIL_EVENTS, ...o });

  it('the setup the owner made today (3 events, 2025-08-27.basil): key ok, endpoint ok, basil ok, lists exactly the missing events', async () => {
    vi.stubEnv('STRIPE_SECRET_KEY', 'rk_test_Restricted');
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://staging.example');
    stripeReply = (url) => (url.includes('/webhook_endpoints') ? json({ data: [endpoint(), endpoint({ url: 'https://other.example/api/billing/webhook' })] }) : json({}, 404));
    const { stripeSetupCheck, formatStripeCheck } = await import('@/lib/server/billing/stripe-check');
    const r = await stripeSetupCheck();
    expect(r).toMatchObject({ keyOk: true, keyKind: 'restricted', mode: 'test', canReadEndpoints: true, otherHosts: ['other.example'] });
    expect(r.webhook).toMatchObject({ host: 'staging.example', status: 'enabled', basil: true, missingRequired: [] });
    expect(r.webhook!.missingNeeded).toEqual(['invoice.paid', 'customer.subscription.updated', 'customer.subscription.deleted', 'charge.refunded']);
    expect(r.webhook!.missingOptional).toEqual(['checkout.session.expired', 'invoice.payment_failed', 'customer.subscription.created', 'charge.dispute.created', 'charge.dispute.closed']);
    const line = formatStripeCheck(r);
    expect(line).toMatch(/^\[stripe-selftest\] ATTENTION mode=test key=restricted key accepted=yes webhook=staging.example status=enabled api=2025-08-27.basil missing needed: invoice.paid/);
    expect(line).not.toContain('Restricted');
    expect(seen[0].headers['Stripe-Version']).toBe('2025-03-31.basil');
  });

  it('all events added → OK, and the readiness page has no red item from Stripe', async () => {
    vi.stubEnv('STRIPE_SECRET_KEY', 'sk_test_x');
    vi.stubEnv('STRIPE_WEBHOOK_SECRET', 'whsec_x');
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://staging.example');
    vi.stubEnv('APP_ENV', 'staging');
    const { WEBHOOK_EVENTS, formatStripeCheck, stripeSetupCheck } = await import('@/lib/server/billing/stripe-check');
    stripeReply = () => json({ data: [endpoint({ enabled_events: [...WEBHOOK_EVENTS] })] });
    expect(formatStripeCheck(await stripeSetupCheck())).toMatch(/^\[stripe-selftest\] OK /);
    const { paymentsReadiness } = await import('@/lib/server/billing/readiness');
    const r = await paymentsReadiness();
    for (const id of ['stripe_api', 'webhook_endpoint', 'webhook_version', 'webhook_events']) expect(r.checks.find((c) => c.id === id)?.state).toBe('ok');
    expect(r.ready).toBe(true);
  });

  it('a non-basil endpoint version and missing events are red', async () => {
    vi.stubEnv('STRIPE_SECRET_KEY', 'sk_test_x');
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://staging.example');
    stripeReply = () => json({ data: [endpoint({ api_version: '2024-06-20', enabled_events: ['checkout.session.completed'] })] });
    const { paymentsReadiness } = await import('@/lib/server/billing/readiness');
    const r = await paymentsReadiness();
    expect(r.checks.find((c) => c.id === 'webhook_version')).toMatchObject({ state: 'missing', detail: { version: '2024-06-20' } });
    expect(r.checks.find((c) => c.id === 'webhook_events')?.state).toBe('missing');
    expect(String(r.checks.find((c) => c.id === 'webhook_events')?.detail?.missing)).toContain('checkout.session.async_payment_succeeded');
  });

  it('no endpoint for this site, a rejected key, and a key without the endpoints permission are reported plainly', async () => {
    vi.stubEnv('STRIPE_SECRET_KEY', 'sk_test_x');
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://staging.example');
    const { stripeSetupCheck } = await import('@/lib/server/billing/stripe-check');
    stripeReply = () => json({ data: [] });
    expect((await stripeSetupCheck()).webhook).toBeNull();
    stripeReply = () => json({ error: { message: 'Invalid API Key' } }, 401);
    expect(await stripeSetupCheck()).toMatchObject({ keyOk: false, error: 'key_rejected' });
    stripeReply = () => json({ error: { message: 'restricted' } }, 403);
    expect(await stripeSetupCheck()).toMatchObject({ keyOk: true, canReadEndpoints: false, error: 'no_permission_webhook_endpoints' });
  });

  it('without NEXT_PUBLIC_SITE_URL, the only endpoint on our path is reported', async () => {
    vi.stubEnv('STRIPE_SECRET_KEY', 'rk_test_x');
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', '');
    stripeReply = () => json({ data: [endpoint({ url: 'https://open-deepskyblue-dolphin-04.hostingersite.com/api/billing/webhook' })] });
    const { stripeSetupCheck } = await import('@/lib/server/billing/stripe-check');
    expect((await stripeSetupCheck()).webhook).toMatchObject({ host: 'open-deepskyblue-dolphin-04.hostingersite.com', apiVersion: '2025-08-27.basil', basil: true });
  });

  it('basil family check', async () => {
    const { isBasil } = await import('@/lib/server/billing/stripe-check');
    expect(['2025-03-31.basil', '2025-08-27.basil'].map(isBasil)).toEqual([true, true]);
    expect(['2024-06-20', '2025-09-30.clover', undefined].map(isBasil)).toEqual([false, false, false]);
  });
});

