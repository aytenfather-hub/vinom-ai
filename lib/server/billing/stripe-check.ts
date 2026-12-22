import 'server-only';
import { siteUrl } from '@/lib/env';
import { isLiveKey, stripe, StripeError } from './stripe';

/** The Stripe events the webhook handles (handleStripeEvent in service.ts). */
export const WEBHOOK_EVENTS = [
  'checkout.session.completed', 'checkout.session.async_payment_succeeded', 'checkout.session.async_payment_failed',
  'checkout.session.expired', 'invoice.paid', 'invoice.payment_failed', 'customer.subscription.created', 'customer.subscription.updated',
  'customer.subscription.deleted', 'charge.refunded', 'charge.dispute.created', 'charge.dispute.closed',
] as const;
/** The three Managed Payments requires (fulfilment only from these). */
export const REQUIRED_EVENTS = WEBHOOK_EVENTS.slice(0, 3);
/** Without these a subscription is paid but never credited, a refund never takes the credits back. */
export const NEEDED_EVENTS = ['invoice.paid', 'customer.subscription.updated', 'customer.subscription.deleted', 'charge.refunded'] as const;
/** The API version family the code reads (service.ts): any basil release (2025-03-31.basil and later). */
export const isBasil = (v: string | undefined) => !!v && /^2025-(0[3-9]|1[0-2])-\d\d\.basil$/.test(v);

export const WEBHOOK_PATH = '/api/billing/webhook';

type Endpoint = { id: string; url: string; status: string; api_version: string | null; enabled_events: string[]; livemode: boolean };

export interface StripeSetupCheck {
  configured: boolean;
  mode: 'test' | 'live' | 'none';
  keyKind: 'secret' | 'restricted' | 'none';
  /** the key was accepted by Stripe */
  keyOk: boolean;
  /** the key may read webhook endpoints (a restricted key needs "Webhook Endpoints: Read") */
  canReadEndpoints: boolean;
  /** our endpoint for this site, matched by host + path */
  webhook: null | { host: string; status: string; apiVersion: string | null; basil: boolean; missingRequired: string[]; missingNeeded: string[]; missingOptional: string[]; allEvents: boolean };
  /** other endpoints of this Stripe account on the same path (other sites), by host only */
  otherHosts: string[];
  error?: string;
  at: string;
}

/**
 * Asks Stripe, with this server's key, how the account is set up for this site: key accepted, test or live, and the
 * webhook endpoint for `${siteUrl()}/api/billing/webhook` (status, API version, which of our events are missing).
 * Reports hosts, event names and versions only: never a key, a secret, an id or an amount.
 */
export async function stripeSetupCheck(env: NodeJS.ProcessEnv = process.env): Promise<StripeSetupCheck> {
  const at = new Date().toISOString();
  const key = env.STRIPE_SECRET_KEY?.trim() ?? '';
  const base: StripeSetupCheck = { configured: !!key, mode: key ? (isLiveKey(key) ? 'live' : 'test') : 'none', keyKind: !key ? 'none' : key.startsWith('rk_') ? 'restricted' : 'secret', keyOk: false, canReadEndpoints: false, webhook: null, otherHosts: [], at };
  if (!key) return base;
  let list: Endpoint[];
  try {
    list = (await stripe<{ data: Endpoint[] }>('GET', '/webhook_endpoints', { limit: 100 }, { timeoutMs: 10_000 })).data ?? [];
  } catch (e) {
    if (e instanceof StripeError && e.status === 403) return { ...base, keyOk: true, error: 'no_permission_webhook_endpoints' };
    if (e instanceof StripeError && e.status === 401) return { ...base, error: 'key_rejected' };
    return { ...base, error: e instanceof StripeError ? `stripe_${e.status}` : 'network' };
  }
  const host = hostOf(siteUrl());
  const ours = list.filter((w) => pathOf(w.url) === WEBHOOK_PATH);
  // without NEXT_PUBLIC_SITE_URL the host is unknown: if this account has exactly one endpoint on our path, report that one
  const mine = ours.find((w) => hostOf(w.url) === host) ?? (process.env.NEXT_PUBLIC_SITE_URL?.trim() ? undefined : ours.length === 1 ? ours[0] : undefined);
  const out: StripeSetupCheck = { ...base, keyOk: true, canReadEndpoints: true, otherHosts: [...new Set(ours.filter((w) => w !== mine).map((w) => hostOf(w.url)))] };
  if (mine) {
    const all = mine.enabled_events.includes('*');
    const has = (e: string) => all || mine.enabled_events.includes(e);
    out.webhook = {
      host: hostOf(mine.url),
      status: mine.status,
      apiVersion: mine.api_version,
      basil: isBasil(mine.api_version ?? undefined),
      allEvents: all,
      missingRequired: REQUIRED_EVENTS.filter((e) => !has(e)),
      missingNeeded: NEEDED_EVENTS.filter((e) => !has(e)),
      missingOptional: WEBHOOK_EVENTS.filter((e) => !has(e) && !(REQUIRED_EVENTS as readonly string[]).includes(e) && !(NEEDED_EVENTS as readonly string[]).includes(e)),
    };
  }
  return out;
}

function hostOf(u: string) {
  try { return new URL(u).host; } catch { return ''; }
}
function pathOf(u: string) {
  try { return new URL(u).pathname.replace(/\/+$/, ''); } catch { return ''; }
}

/** One log line: `[stripe-selftest] OK …` or `[stripe-selftest] ATTENTION …`. */
export function formatStripeCheck(r: StripeSetupCheck): string {
  if (!r.configured) return '[stripe-selftest] not configured (no STRIPE_SECRET_KEY)';
  const head = `mode=${r.mode} key=${r.keyKind}`;
  if (!r.keyOk) return `[stripe-selftest] FAILED ${head} key accepted=no (${r.error ?? 'unknown'})`;
  if (!r.canReadEndpoints) return `[stripe-selftest] ATTENTION ${head} key accepted=yes; cannot read webhook endpoints (${r.error})`;
  if (!r.webhook) return `[stripe-selftest] ATTENTION ${head} key accepted=yes; no webhook endpoint for ${hostOf(siteUrl()) || '(NEXT_PUBLIC_SITE_URL not set)'}${WEBHOOK_PATH}${r.otherHosts.length ? `; endpoints on: ${r.otherHosts.join(', ')}` : ''}`;
  const w = r.webhook;
  const good = w.status === 'enabled' && w.basil && !w.missingRequired.length && !w.missingNeeded.length;
  return `[stripe-selftest] ${good ? 'OK' : 'ATTENTION'} ${head} key accepted=yes webhook=${w.host} status=${w.status} api=${w.apiVersion ?? 'account default'}${w.basil ? '' : ' (not basil)'}` +
    (w.allEvents ? ' events=all' : '') +
    (w.missingRequired.length ? ` missing required: ${w.missingRequired.join(',')}` : '') +
    (w.missingNeeded.length ? ` missing needed: ${w.missingNeeded.join(',')}` : '') +
    (w.missingOptional.length ? ` missing optional: ${w.missingOptional.join(',')}` : '');
}
