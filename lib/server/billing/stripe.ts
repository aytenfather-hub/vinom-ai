import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { NotConfiguredError, serverSecret } from '@/lib/env';

/**
 * Stripe over its REST API with fetch: no SDK, no extra dependency. The API version is pinned so a
 * dashboard upgrade can never change the shape of what we read. Keys come only from the environment
 * (STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET); nothing here logs them.
 *
 * One version for every request. Managed Payments needs 2025-03-31.basil or later. Create the webhook endpoint
 * in the Stripe Dashboard with this same API version, so the event payloads have the shapes read in service.ts.
 */
export const STRIPE_API_VERSION = '2025-03-31.basil';

/**
 * Stripe Managed Payments (from docs.stripe.com, checked by the owner):
 *  - `managed_payments[enabled]=true` on Checkout Session creation, for mode=payment and mode=subscription
 *  - API version 2025-03-31.basil or later (STRIPE_API_VERSION above)
 *  - every product carries an eligible tax code: txcd_10105001 (AIaaS – Cloud Based – Personal Use);
 *    the Business plan txcd_10105002 (AIaaS – Cloud Based – Business Use)
 *  - fulfilment only from the webhook: checkout.session.completed, checkout.session.async_payment_succeeded,
 *    checkout.session.async_payment_failed (never from the success page)
 *  - the seller of record is Link / Lemon Squeezy LLC (a Stripe company)
 * Prices are tax-inclusive (`tax_behavior=inclusive`): the buyer pays the number shown on the site.
 */
export const PRODUCT_TAX_CODE = 'txcd_10105001';
/** The Business plan is sold for commercial use: AIaaS – Cloud Based – Business Use (eligible for Managed Payments). */
export const BUSINESS_TAX_CODE = 'txcd_10105002';
/** Tax code of one product: Business plan → business use; every other plan and every credit pack → personal use. */
export const taxCodeFor = (product: { kind: string; planId?: string }) =>
  product.kind === 'subscription' && product.planId === 'business' ? BUSINESS_TAX_CODE : PRODUCT_TAX_CODE;
export const PRICE_TAX_BEHAVIOR = 'inclusive';
/** The Checkout Session parameters that turn Managed Payments on (merged into every session we create). */
export const managedPaymentsParams = () => ({ managed_payments: { enabled: true } });

const BASE = 'https://api.stripe.com/v1';

export type StripeErrorDetail = { type?: string; param?: string; requestId?: string; declineCode?: string };

export class StripeError extends Error {
  constructor(public status: number, public code: string | undefined, message: string, public detail: StripeErrorDetail = {}) {
    super(message);
    this.name = 'StripeError';
  }
}

/** Masks anything secret or personal that a Stripe message can echo back: keys, webhook secrets, email addresses. */
export function redactStripeText(s: string): string {
  return s
    .replace(/\b(sk|rk|pk)_(test|live)_[A-Za-z0-9*]+/g, '$1_$2_[redacted]')
    .replace(/\bwhsec_[A-Za-z0-9*]+/g, 'whsec_[redacted]')
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[email]');
}

/** One log line for a Stripe error: status, type, code, param, message, request id. Never a key or an email. */
export function describeStripeError(e: StripeError): string {
  const d = e.detail;
  const msg = redactStripeText(e.message).replace(/\s+/g, ' ').slice(0, 400);
  return `status=${e.status} type=${d.type ?? '-'} code=${e.code ?? '-'} param=${d.param ?? '-'}${d.declineCode ? ` decline_code=${d.declineCode}` : ''} request_id=${d.requestId ?? '-'} message="${msg}"`;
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
  const json = (await res.json().catch(() => ({}))) as { error?: { type?: string; code?: string; param?: string; message?: string; decline_code?: string } } & T;
  if (!res.ok) {
    const err = json.error ?? {};
    throw new StripeError(res.status, err.code, err.message ?? `Stripe ${res.status}`, {
      type: err.type,
      param: err.param,
      declineCode: err.decline_code,
      requestId: res.headers.get('request-id') ?? undefined,
    });
  }
  return json;
}

/**
 * Can this server take payments right now, and are they real? Asked per viewer: `admin` is the viewer's role.
 * - `payments.live` switch ON → checkout opens for everyone (live or test, as the key says).
 * - Switch OFF + a Stripe TEST key (sk_test_/rk_test_) → test mode for ADMINS ONLY, on every site and whatever
 *   APP_ENV says: the team can run test cards on the real site while visitors (and search engines) see no checkout.
 *   Test orders are numbered TEST-VIN-… because Stripe marks them livemode=false.
 * - Switch OFF + a live key → ADMINS ONLY too: the owner makes one small real payment (and refunds it) before
 *   opening checkout to everyone. Customers still see no checkout.
 * - A named test account (see paymentTesterFlag) counts as an admin here, and only here.
 */
export type PaymentsState = { open: boolean; livemode: boolean; reason?: 'not_configured' | 'off' | 'admin_only' };
/**
 * One named account can pay while the switch is OFF, like an admin and without any admin rights: a row in
 * feature_flags with this key and enabled=true. Turn the row off (or delete it) and that account is closed again.
 */
export const paymentTesterFlag = (userId: string) => `payments.tester:${userId}`;
export function paymentsState(liveSwitch: boolean, viewer: { admin?: boolean; tester?: boolean } = {}): PaymentsState {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) return { open: false, livemode: false, reason: 'not_configured' };
  const livemode = isLiveKey(key);
  if (liveSwitch) return { open: true, livemode };
  return viewer.admin || viewer.tester ? { open: true, livemode } : { open: false, livemode, reason: 'admin_only' };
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
