import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { appEnv, NotConfiguredError, serverSecret } from '@/lib/env';

/**
 * Stripe over its REST API with fetch: no SDK, no extra dependency. The API version is pinned so a
 * dashboard upgrade can never change the shape of what we read. Keys come only from the environment
 * (STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET); nothing here logs them.
 */
export const STRIPE_API_VERSION = '2024-06-20';

/**
 * Stripe Managed Payments: Stripe is the merchant of record and calculates, collects and remits the tax of the
 * buyer's country. Enabled per Checkout Session with `managed_payments[enabled]=true`, which needs a Managed-Payments
 * capable API version on that one request (the rest of the integration stays on STRIPE_API_VERSION, so the shapes we
 * read from webhooks, subscriptions and charges do not change).
 *
 * VERIFIED ONLY FROM STRIPE'S DOCS SEARCH SNIPPETS (docs.stripe.com could not be fetched from the build machine):
 *  - param name `managed_payments[enabled]` — docs.stripe.com/payments/managed-payments/set-up, /update-checkout
 *  - preview API version "2025-04-30.preview or later"; the update-checkout examples use 2026-03-25.preview
 *  - tax code goes in `line_items[][price_data][product_data][tax_code]` and must be an eligible digital-goods code
 *  - `automatic_tax` is not used: Managed Payments takes over tax calculation
 * Check these against the live docs (and a test-mode session) before switching payments.live on.
 */
export const MANAGED_PAYMENTS_API_VERSION = '2026-03-25.preview';
/** Stripe tax code of every VINOM product: AIaaS – Cloud Based – Personal Use. */
export const PRODUCT_TAX_CODE = 'txcd_10105001';
/** The Checkout Session parameters that turn Managed Payments on (merged into every session we create). */
export const managedPaymentsParams = () => ({ managed_payments: { enabled: true } });

const BASE = 'https://api.stripe.com/v1';

export class StripeError extends Error {
  constructor(public status: number, public code: string | undefined, message: string) {
    super(message);
    this.name = 'StripeError';
  }
}

type Param = string | number | boolean | null | undefined | Param[] | { [k: string]: Param };

/** Stripe's form encoding: a[b][0][c]=v. Undefined and null values are left out. */
export function formEncode(params: Record<string, Param>): string {
  const out: string[] = [];
  const walk = (key: string, v: Param) => {
    if (v === undefined || v === null) return;
    if (Array.isArray(v)) v.forEach((item, i) => walk(`${key}[${i}]`, item));
    else if (typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(`${key}[${k}]`, x);
    else out.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(v))}`);
  };
  for (const [k, v] of Object.entries(params)) walk(k, v);
  return out.join('&');
}

const secretKey = () => serverSecret('STRIPE_SECRET_KEY', 'stripe');
/** A live key (sk_live_ / rk_live_) charges real cards; anything else is Stripe's test mode. */
export const isLiveKey = (key: string) => /^(sk|rk)_live_/.test(key);

export async function stripe<T = Record<string, unknown>>(
  method: 'GET' | 'POST' | 'DELETE',
  path: string,
  params: Record<string, Param> = {},
  opts: { idempotencyKey?: string; timeoutMs?: number; apiVersion?: string } = {},
): Promise<T> {
  const body = formEncode(params);
  const url = method === 'GET' && body ? `${BASE}${path}?${body}` : `${BASE}${path}`;
  const res = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${secretKey()}`,
      'Stripe-Version': opts.apiVersion ?? STRIPE_API_VERSION,
      ...(method === 'POST' ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}),
      ...(opts.idempotencyKey ? { 'Idempotency-Key': opts.idempotencyKey } : {}),
    },
    body: method === 'POST' ? body : undefined,
    signal: AbortSignal.timeout(opts.timeoutMs ?? 15_000),
    cache: 'no-store',
  });
  const json = (await res.json().catch(() => ({}))) as { error?: { code?: string; message?: string } } & T;
  if (!res.ok) throw new StripeError(res.status, json.error?.code, json.error?.message ?? `Stripe ${res.status}`);
  return json;
}

/**
 * Can this server take payments right now, and are they real?
 * - `payments.live` switch ON → checkout opens (live or test, as the key says).
 * - Switch OFF → only a Stripe TEST key on the staging site (APP_ENV=staging) may open checkout.
 * Production with the switch off never opens checkout, whatever key is set.
 */
export type PaymentsState = { open: boolean; livemode: boolean; reason?: 'not_configured' | 'off' };
export function paymentsState(liveSwitch: boolean): PaymentsState {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) return { open: false, livemode: false, reason: 'not_configured' };
  const livemode = isLiveKey(key);
  if (liveSwitch) return { open: true, livemode };
  if (!livemode && appEnv() === 'staging') return { open: true, livemode: false };
  return { open: false, livemode, reason: 'off' };
}

/** Stripe-Signature: t=<unix>,v1=<hex hmac of "t.body">. Constant-time compare, 5-minute tolerance. */
export function verifyStripeSignature(rawBody: string, header: string | null, secret: string, nowSec = Math.floor(Date.now() / 1000), toleranceSec = 300): boolean {
  if (!header) return false;
  const parts = header.split(',').map((p) => p.trim().split('='));
  const t = Number(parts.find(([k]) => k === 't')?.[1]);
  const sigs = parts.filter(([k]) => k === 'v1').map(([, v]) => v ?? '');
  if (!Number.isFinite(t) || !sigs.length) return false;
  if (Math.abs(nowSec - t) > toleranceSec) return false;
  const expected = Buffer.from(createHmac('sha256', secret).update(`${t}.${rawBody}`, 'utf8').digest('hex'));
  return sigs.some((s) => {
    const got = Buffer.from(s);
    return got.length === expected.length && timingSafeEqual(got, expected);
  });
}

export function webhookSecret(): string {
  const s = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (!s) throw new NotConfiguredError('stripe');
  return s;
}

export type StripeEvent = { id: string; type: string; livemode: boolean; created: number; data: { object: Record<string, unknown> } };
