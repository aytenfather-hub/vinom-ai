import 'server-only';
import { appEnv, siteUrl } from '@/lib/env';
import { featureOn } from '@/lib/server/gen/agents';
import { isLiveKey, PRICE_TAX_BEHAVIOR, PRODUCT_TAX_CODE, STRIPE_API_VERSION, managedPaymentsParams } from './stripe';

/**
 * Payments readiness for the admin page: which settings are in place, by NAME only. No value, no part of a value
 * and no length is ever returned; a Stripe key is reported only as "test" or "live" (from its prefix).
 */
export type CheckState = 'ok' | 'missing' | 'warn' | 'info';
export type ReadinessCheck = { id: string; state: CheckState; env?: string[]; where?: 'hostinger' | 'stripe' | 'admin'; detail?: Record<string, string | boolean> };

/** The Stripe events the webhook handles (lib/server/billing/service.ts handleStripeEvent). */
export const WEBHOOK_EVENTS = [
  'checkout.session.completed', 'checkout.session.async_payment_succeeded', 'checkout.session.async_payment_failed',
  'checkout.session.expired', 'invoice.paid', 'customer.subscription.created', 'customer.subscription.updated',
  'customer.subscription.deleted', 'charge.refunded',
] as const;
/** The three Managed Payments requires (fulfilment only from these). */
export const REQUIRED_EVENTS = WEBHOOK_EVENTS.slice(0, 3);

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
    { id: 'managed_payments', state: mp ? 'ok' : 'missing', detail: { version: STRIPE_API_VERSION, taxCode: PRODUCT_TAX_CODE, taxBehavior: PRICE_TAX_BEHAVIOR } },
    { id: 'webhook_events', state: 'info', where: 'stripe' },
  ];
  for (const c of checks) if (c.state === 'ok' && c.id !== 'app_env' && c.id !== 'emails') delete c.env;
  const ready = checks.every((c) => c.state !== 'missing');
  return { checks, webhookUrl: `${siteUrl()}/api/billing/webhook`, events: WEBHOOK_EVENTS, required: REQUIRED_EVENTS, ready };
}
