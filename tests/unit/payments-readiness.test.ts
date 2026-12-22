import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/server/gen/agents', () => ({ featureOn: vi.fn(async () => false) }));

const SECRET = 'sk_test_51SuperSecretValueThatMustNeverLeak';
const WHSEC = 'whsec_AnotherSecretThatMustNeverLeak';

afterEach(() => vi.unstubAllEnvs());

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
