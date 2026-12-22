import 'server-only';
import { appEnv, siteUrl } from '@/lib/env';
import { featureOn } from '@/lib/server/gen/agents';
import { isLiveKey, BUSINESS_TAX_CODE, PRICE_TAX_BEHAVIOR, PRODUCT_TAX_CODE, STRIPE_API_VERSION, managedPaymentsParams } from './stripe';
import { REQUIRED_EVENTS, stripeSetupCheck, WEBHOOK_EVENTS, type StripeSetupCheck } from './stripe-check';

/**
 * Payments readiness for the admin page: which settings are in place, by NAME only. No value, no part of a value
 * and no length is ever returned; a Stripe key is reported only as "test" or "live" (from its prefix).
 */
export type CheckState = 'ok' | 'missing' | 'warn' | 'info';
export type ReadinessCheck = { id: string; state: CheckState; env?: string[]; where?: 'hostinger' | 'stripe' | 'admin'; detail?: Record<string, string | boolean> };

export { WEBHOOK_EVENTS, REQUIRED_EVENTS, NEEDED_EVENTS } from './stripe-check';

const set = (name: string) => !!process.env[name]?.trim();

export async function paymentsReadiness(): Promise<{ checks: ReadinessCheck[]; webhookUrl: string; events: readonly string[]; required: readonly string[]; ready: boolean }> {
  const key = process.env.STRIPE_SECRET_KEY?.trim() ?? '';
  const mode = key ? (isLiveKey(key) ? 'live' : 'test') : 'none';
  const env = appEnv();
  const liveSwitch = await featureOn('payments.live').catch(() => false);
  const mp = managedPaymentsParams().managed_payments.enabled === true;
  const checks: ReadinessCheck[] = [
    { id: 'stripe_key', state: key ? 'ok' : 'missing', env: ['STRIPE_SECRET_KEY'], where: 'hostinger', detail: { mode } },
    { id: 'webhook_secret', state: set('STRIPE_WEBHOOK_SECRET') ? 'ok' : 'missing', env: ['STRIPE_WEBHOOK_SECRET'], where: 'hostinger' },
    { id: 'site_url', state: set('NEXT_PUBLIC_SITE_URL') ? 'ok' : 'missing', env: ['NEXT_PUBLIC_SITE_URL'], where: 'hostinger' },
    { id: 'app_env', state: env === 'staging' || env === 'production' ? 'ok' : 'warn', env: ['APP_ENV'], where: 'hostinger', detail: { value: env } },
    { id: 'live_key_off_production', state: mode === 'live' && env !== 'production' ? 'warn' : 'ok' },
    { id: 'switch', state: 'info', where: 'admin', detail: { on: liveSwitch } },
    { id: 'emails', state: set('RESEND_API_KEY') && set('EMAIL_FROM') ? 'ok' : 'warn', env: ['RESEND_API_KEY', 'EMAIL_FROM'].filter((n) => !set(n)), where: 'hostinger' },
    { id: 'cron', state: set('CRON_SECRET') ? 'ok' : 'warn', env: ['CRON_SECRET'], where: 'hostinger' },
    { id: 'managed_payments', state: mp ? 'ok' : 'missing', detail: { version: STRIPE_API_VERSION, taxCode: PRODUCT_TAX_CODE, taxCodeBusiness: BUSINESS_TAX_CODE, taxBehavior: PRICE_TAX_BEHAVIOR } },
    ...(await stripeChecks(key)),
  ];
  for (const c of checks) if (c.state === 'ok' && c.id !== 'app_env' && c.id !== 'emails') delete c.env;
  const ready = checks.every((c) => c.state !== 'missing');
  return { checks, webhookUrl: `${siteUrl()}/api/billing/webhook`, events: WEBHOOK_EVENTS, required: REQUIRED_EVENTS, ready };
}

/** What Stripe itself says (key accepted, webhook endpoint for this site, its API version and events): see stripe-check.ts. */
async function stripeChecks(key: string): Promise<ReadinessCheck[]> {
  if (!key) return [{ id: 'webhook_events', state: 'info', where: 'stripe', detail: { missing: '—', optional: '—' } }];
  const r: StripeSetupCheck = await stripeSetupCheck().catch(() => ({ configured: true, mode: 'none', keyKind: 'none', keyOk: false, canReadEndpoints: false, webhook: null, otherHosts: [], error: 'network', at: '' }));
  const out: ReadinessCheck[] = [{ id: 'stripe_api', state: r.keyOk ? 'ok' : 'missing', where: 'stripe', detail: { kind: r.keyKind === 'restricted' ? 'restricted key' : r.keyKind === 'secret' ? 'secret key' : r.error ?? 'error' } }];
  if (!r.keyOk) return out;
  if (!r.canReadEndpoints) return [...out, { id: 'webhook_endpoint', state: 'warn', where: 'stripe', detail: { host: `${new URL(siteUrl()).host}/api/billing/webhook`, status: 'unknown: the key may not read webhook endpoints' } }];
  const w = r.webhook;
  if (!w) return [...out, { id: 'webhook_endpoint', state: 'missing', where: 'stripe', detail: { host: `${new URL(siteUrl()).host}/api/billing/webhook`, status: r.otherHosts.length ? `none (endpoints on ${r.otherHosts.join(', ')})` : 'none' } }];
  out.push({ id: 'webhook_endpoint', state: w.status === 'enabled' ? 'ok' : 'missing', where: 'stripe', detail: { host: `${w.host}/api/billing/webhook`, status: w.status } });
  out.push({ id: 'webhook_version', state: w.basil ? 'ok' : 'missing', where: 'stripe', detail: { version: w.apiVersion ?? '' } });
  out.push({
    id: 'webhook_events',
    state: w.missingRequired.length || w.missingNeeded.length ? 'missing' : w.missingOptional.length ? 'warn' : 'ok',
    where: 'stripe',
    detail: { missing: [...w.missingRequired, ...w.missingNeeded].join(', ') || '—', optional: w.missingOptional.join(', ') || '—' },
  });
  return out;
}

