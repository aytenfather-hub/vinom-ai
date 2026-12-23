import 'server-only';
import { createServiceClient } from '@/lib/supabase/admin';
import { siteUrl } from '@/lib/env';
import { pathPrefix } from '@/i18n/routing';
import { TERMS_VERSION } from '@/config/company';
import { featureOn } from '@/lib/server/gen/agents';
import type { BillingDoc, BillingLine, Currency, L10nText } from '@/lib/billing/types';
import type { Json } from '@/lib/supabase/types';
import { IMMEDIATE_ACCESS_TEXT, IMMEDIATE_ACCESS_VERSION, RENEWAL_CONSENT_VERSION, renewalConsentText, packProduct, planProduct, type Interval, type Product } from './catalog';
import { fmtMoney } from '@/lib/utils';
import { managedPaymentsParams, paymentsState, PRICE_TAX_BEHAVIOR, paymentTesterFlag, stripe, StripeError, taxCodeFor, type StripeEvent } from './stripe';
import { termsUrlFor, type RequestMeta } from './evidence';

type Locale = 'en' | 'ar';
const db = () => createServiceClient();

export async function currentPaymentsState(viewer: { admin?: boolean; tester?: boolean } = {}) {
  return paymentsState(await featureOn('payments.live'), viewer);
}

/** The permanent plan of an internal account (subscriptions.internal): Business. */
export const INTERNAL_PLAN = 'business' as const;

// ------------------------------------------------------------------------------------------ checkout

export type CheckoutInput =
  | { kind: 'credits'; packId: string; consent: true; locale: Locale }
  | { kind: 'subscription'; planId: string; interval: Interval; consent: true; renewalConsent: true; locale: Locale };

/** The line item of one product: priced here (tax-inclusive, so the buyer pays the shown price), with the Managed Payments tax code. */
export function lineItemFor(product: Product) {
  return {
    quantity: 1,
    price_data: {
      currency: 'usd',
      unit_amount: product.amountMinor,
      tax_behavior: PRICE_TAX_BEHAVIOR,
      product_data: { name: `VINOM — ${product.name.en}`, tax_code: taxCodeFor(product) },
      ...(product.kind === 'subscription' ? { recurring: { interval: product.interval } } : {}),
    },
  };
}

/**
 * The Checkout Session request for one product (Managed Payments). Used by createCheckout and by the start-up
 * checkout probe (checkout-probe.ts), so the probe sends exactly what a buyer's click sends.
 */
export function checkoutSessionParams(
  product: Product,
  o: { orderId: string; userId: string; email: string; customerId: string | null; locale: Locale; nowMs?: number },
) {
  const base = `${siteUrl()}${pathPrefix(o.locale)}/app/settings/billing`;
  const meta = {
    order_id: o.orderId,
    user_id: o.userId,
    kind: product.kind,
    ...(product.kind === 'subscription' ? { plan_id: product.planId, interval: product.interval } : { pack_id: product.packId }),
  };
  return {
    mode: product.kind === 'subscription' ? 'subscription' : 'payment',
    line_items: [lineItemFor(product)],
    ...managedPaymentsParams(),
    client_reference_id: o.userId,
    ...(o.customerId ? { customer: o.customerId } : { customer_email: o.email }),
    ...(product.kind === 'credits' && !o.customerId ? { customer_creation: 'always' } : {}),
    metadata: meta,
    ...(product.kind === 'subscription' ? { subscription_data: { metadata: meta } } : { payment_intent_data: { metadata: meta } }),
    billing_address_collection: 'auto',
    locale: 'auto',
    success_url: `${base}?checkout=success&order=${o.orderId}`,
    cancel_url: `${base}?checkout=cancelled`,
    // no custom_text: Stripe refuses it with Managed Payments ("You cannot use custom_text with Managed Payments").
    // The company line is shown in our own review-and-pay step before this page opens.
    expires_at: Math.floor((o.nowMs ?? Date.now()) / 1000) + 60 * 60, // 1 hour
  };
}

export type CheckoutResult = { ok: true; url: string; orderId: string } | { ok: false; status: number; code: string; message: string };

/**
 * Opens a Stripe Checkout page (Managed Payments: Stripe is the merchant of record) for a product priced here.
 * The order row and its evidence row (the exact immediate-access words shown, that the box was ticked, time, Terms
 * version, IP and user agent from the request headers) are written before Stripe is called: no evidence, no payment.
 */
export async function createCheckout(user: { id: string; email: string; role?: string }, input: CheckoutInput, evidence: RequestMeta = { ip: null, userAgent: null }): Promise<CheckoutResult> {
  // the route already refuses a missing box; this is the same rule where the order is made
  if ((input as { consent?: unknown }).consent !== true) return { ok: false, status: 400, code: 'consent_required', message: 'Please tick the box to continue' };
  const state = await currentPaymentsState({ admin: user.role === 'admin', tester: await featureOn(paymentTesterFlag(user.id)) });
  if (!state.open) return { ok: false, status: 503, code: state.reason === 'not_configured' ? 'not_configured' : 'coming_soon', message: 'Payments are not open yet' };
  const product = input.kind === 'credits' ? packProduct(input.packId) : planProduct(input.planId, input.interval);
  if (!product) return { ok: false, status: 400, code: 'invalid_product', message: 'Unknown product' };
  if (product.kind === 'subscription' && (input as { renewalConsent?: unknown }).renewalConsent !== true) {
    return { ok: false, status: 400, code: 'consent_required', message: 'Please tick the box to continue' };
  }
  // The exact words the buyer agreed to: immediate access, plus automatic renewal for a subscription.
  const consentWords = product.kind === 'subscription'
    ? `${IMMEDIATE_ACCESS_TEXT[input.locale]} || ${renewalConsentText(input.locale, fmtMoney(product.amountMinor / 100, input.locale), product.interval)}`
    : IMMEDIATE_ACCESS_TEXT[input.locale];
  const consentVersion = product.kind === 'subscription' ? `${IMMEDIATE_ACCESS_VERSION}+${RENEWAL_CONSENT_VERSION}` : IMMEDIATE_ACCESS_VERSION;

  const sb = db();
  const { data: sub } = await sb.from('subscriptions').select('plan_id, status, stripe_customer_id, stripe_subscription_id').eq('user_id', user.id).maybeSingle();
  if (product.kind === 'subscription' && sub?.stripe_subscription_id && sub.status !== 'canceled' && sub.plan_id !== 'free') {
    return { ok: false, status: 409, code: 'has_subscription', message: 'You already have a plan. Cancel it first or contact support to change it.' };
  }

  const now = new Date().toISOString();
  const { data: order, error } = await sb
    .from('billing_orders')
    .insert({
      user_id: user.id,
      kind: product.kind,
      plan_id: product.kind === 'subscription' ? product.planId : null,
      interval: product.kind === 'subscription' ? product.interval : null,
      pack_id: product.kind === 'credits' ? product.packId : null,
      credits: product.kind === 'credits' ? product.credits : product.monthlyCredits,
      amount_minor: product.amountMinor,
      currency: 'USD',
      immediate_access_consent: true,
      consent_at: now,
      consent_text: `${consentVersion} | ${input.locale} | ${consentWords}`,
      terms_version: TERMS_VERSION,
      livemode: state.livemode,
    })
    .select('id')
    .single();
  if (error || !order) throw error ?? new Error('order_insert_failed');
  // dispute evidence: append-only, kept 6 years. If it cannot be written the checkout does not open.
  const { error: evErr } = await sb.from('order_consents').insert({
    order_id: order.id,
    user_id: user.id,
    consented_at: now,
    consent_checked: true,
    consent_text: consentWords,
    consent_text_version: consentVersion,
    locale: input.locale,
    terms_version: TERMS_VERSION,
    ip: evidence.ip,
    user_agent: evidence.userAgent,
  });
  if (evErr) throw evErr;

  const session = await stripe<{ id: string; url: string }>(
    'POST',
    '/checkout/sessions',
    checkoutSessionParams(product, { orderId: order.id, userId: user.id, email: user.email, customerId: await usableCustomer(user.id, sub?.stripe_customer_id ?? null), locale: input.locale }),
    { idempotencyKey: `checkout:${order.id}` },
  );
  await sb.from('billing_orders').update({ stripe_session_id: session.id }).eq('id', order.id);
  return { ok: true, url: session.url, orderId: order.id };
}

// ------------------------------------------------------------------------------------------ webhook

type Obj = Record<string, unknown>;
const str = (v: unknown) => (typeof v === 'string' ? v : undefined);
const num = (v: unknown) => (typeof v === 'number' ? v : undefined);
const obj = (v: unknown) => (v && typeof v === 'object' ? (v as Obj) : {});
const idOf = (v: unknown) => str(v) ?? str(obj(v).id);
const iso = (unix?: number) => (unix ? new Date(unix * 1000).toISOString() : undefined);

/** One Stripe event. Every step is safe to repeat: Stripe retries, and events can arrive in any order. */
export async function handleStripeEvent(ev: StripeEvent): Promise<string> {
  const o = ev.data.object;
  // Every Checkout Session we open carries metadata.order_id + client_reference_id. A session without them (a Stripe
  // test event, a payment link, another integration on the account) is not ours: answer 200 without touching the DB.
  if (ev.type.startsWith('checkout.session.') && !str(obj(o.metadata).order_id) && !str(o.client_reference_id)) return 'not_ours';
  switch (ev.type) {
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded':
      return onCheckoutCompleted(o, ev.livemode);
    case 'checkout.session.async_payment_failed':
      await db().from('billing_orders').update({ status: 'failed' }).eq('stripe_session_id', String(o.id)).eq('status', 'pending');
      return 'payment_failed';
    case 'checkout.session.expired':
      await db().from('billing_orders').update({ status: 'expired' }).eq('stripe_session_id', String(o.id)).eq('status', 'pending');
      return 'expired';
    case 'invoice.paid':
      return onInvoicePaid(o, ev.livemode);
    case 'invoice.payment_failed':
      return onInvoicePaymentFailed(o, ev.livemode);
    case 'customer.subscription.created':
    case 'customer.subscription.updated':
    case 'customer.subscription.deleted':
      return syncSubscription(o, ev.type === 'customer.subscription.deleted');
    case 'charge.refunded':
      return onChargeRefunded(o, ev.livemode);
    case 'charge.dispute.created':
    case 'charge.dispute.closed':
      return onDispute(o, ev.type === 'charge.dispute.closed', ev.livemode);
    default:
      return 'ignored';
  }
}

async function orderFor(id: string | undefined, userId: string | undefined) {
  if (!id || !userId) return null;
  const { data } = await db().from('billing_orders').select('*').eq('id', id).eq('user_id', userId).maybeSingle();
  return data;
}

async function onCheckoutCompleted(s: Obj, livemode: boolean): Promise<string> {
  const meta = obj(s.metadata);
  const order = await orderFor(str(meta.order_id), str(s.client_reference_id));
  if (!order) return 'no_order';
  if (order.livemode !== livemode) return 'mode_mismatch';
  const customer = idOf(s.customer);
  const details = obj(s.customer_details);
  await rememberCustomer(order.user_id, customer, str(details.name), str(obj(details.address).country));

  if (s.mode === 'subscription') {
    // a delayed payment method completes the session unpaid: the order stays pending until async_payment_succeeded
    if (s.payment_status === 'unpaid') return 'awaiting_payment';
    await db().from('billing_orders').update({ status: 'paid', paid_at: new Date().toISOString() }).eq('id', order.id).eq('status', 'pending');
    const subId = idOf(s.subscription);
    if (subId) await syncSubscription(await stripe<Obj>('GET', `/subscriptions/${subId}`), false);
    return 'subscription_started'; // credits + invoice come with invoice.paid
  }

  if (s.payment_status !== 'paid') return 'awaiting_payment';
  const pi = idOf(s.payment_intent);
  if (!pi) return 'no_payment_intent';
  // payment_ref = the credit_ledger ref of this order's grant (first-use attribution)
  await db().from('billing_orders').update({ status: 'paid', paid_at: new Date().toISOString(), payment_ref: pi }).eq('id', order.id).eq('status', 'pending');
  const product = order.pack_id ? packProduct(order.pack_id) : null;
  if (!product || product.kind !== 'credits') return 'unknown_pack';
  await grantOnce(order.user_id, order.credits, 'purchase', `Credits · ${product.name.en}`, pi);
  const intent = await stripe<Obj>('GET', `/payment_intents/${pi}`, { expand: ['latest_charge'] });
  const charge = obj(intent.latest_charge);
  const receiptUrl = str(charge.receipt_url);
  if (receiptUrl) await db().from('billing_orders').update({ receipt_url: receiptUrl }).eq('id', order.id);
  await issueInvoice({
    userId: order.user_id,
    orderId: order.id,
    stripeRef: pi,
    livemode,
    product,
    amountMinor: num(s.amount_total) ?? order.amount_minor,
    currency: (str(s.currency)?.toUpperCase() ?? 'USD') as Currency,
    paidAt: iso(num(charge.created)) ?? new Date().toISOString(),
    payment: paymentOf(charge, pi),
    receiptKind: 'credits',
    consentAt: order.consent_at,
    termsVersion: order.terms_version,
    receiptUrl,
    listAmountMinor: order.amount_minor,
  });
  return 'credits_granted';
}

/** API 2025-03-31.basil: an invoice's subscription and its metadata live under parent.subscription_details. */
const subscriptionDetailsOf = (inv: Obj) => obj(obj(inv.parent).subscription_details);

/**
 * API 2025-03-31.basil removed invoice.charge and invoice.payment_intent: the payment of an invoice is an
 * InvoicePayment. Returns its PaymentIntent id and that intent's latest charge (for the receipt and card).
 */
async function invoicePaymentOf(invoiceId: string): Promise<{ pi?: string; charge: Obj }> {
  const list = await stripe<{ data: Obj[] }>('GET', '/invoice_payments', { invoice: invoiceId, limit: 10 });
  const paid = list.data.find((p) => p.status === 'paid') ?? list.data[0];
  const pi = idOf(obj(paid?.payment).payment_intent);
  if (!pi) return { charge: {} };
  const intent = await stripe<Obj>('GET', `/payment_intents/${pi}`, { expand: ['latest_charge'] });
  return { pi, charge: obj(intent.latest_charge) };
}

/**
 * A renewal (or first) invoice could not be charged. Stripe retries by itself and, when enabled in the Dashboard,
 * emails the customer. Here: the subscription is marked past_due (no plan credits until invoice.paid), and the
 * failure is logged for the admin (one alert per invoice and attempt). invoice.paid later puts it back to active.
 */
async function onInvoicePaymentFailed(inv: Obj, livemode: boolean): Promise<string> {
  const subId = idOf(subscriptionDetailsOf(inv).subscription) ?? idOf(inv.subscription);
  if (!subId) return 'ignored';
  const sub = await stripe<Obj>('GET', `/subscriptions/${subId}`);
  const userId = str(obj(sub.metadata).user_id);
  if (!userId) return 'no_metadata';
  await syncSubscription(sub, false);
  // Stripe may still report the subscription active while it retries: mark it so the account shows the problem
  await db().from('subscriptions').update({ status: 'past_due' }).eq('user_id', userId).eq('stripe_subscription_id', subId).neq('status', 'canceled');
  const attempt = num(inv.attempt_count) ?? 1;
  const amount = num(inv.amount_due) ?? 0;
  const currency = (str(inv.currency) ?? '').toUpperCase();
  await db().rpc('raise_admin_alert', {
    p_kind: 'payment_failed',
    p_severity: 'warning',
    p_title: `Renewal payment failed (${(amount / 100).toFixed(2)} ${currency}), attempt ${attempt}`,
    p_details: { invoice: String(inv.id ?? ''), subscription: subId, user: userId, attempt, reason: str(inv.billing_reason) ?? null, next_attempt: iso(num(inv.next_payment_attempt)) ?? null, livemode } as Json,
    p_dedupe: `payment_failed:${String(inv.id ?? '')}:${attempt}`,
  });
  return 'payment_failed_marked';
}

async function onInvoicePaid(inv: Obj, livemode: boolean): Promise<string> {
  const details = subscriptionDetailsOf(inv);
  const subId = idOf(details.subscription);
  if (!subId || !num(inv.amount_paid)) return 'ignored';
  const meta = obj(details.metadata);
  const userId = str(meta.user_id);
  const planId = str(meta.plan_id);
  const interval = str(meta.interval) as Interval | undefined;
  if (!userId || !planId || !interval) return 'no_metadata';
  const product = planProduct(planId, interval);
  if (!product || product.kind !== 'subscription') return 'unknown_plan';
  const invoiceId = String(inv.id);
  const first = inv.billing_reason === 'subscription_create';
  const order = first ? await orderFor(str(meta.order_id), userId) : null;
  if (first && order && order.livemode !== livemode) return 'mode_mismatch';

  if (first && order) await db().from('billing_orders').update({ payment_ref: invoiceId }).eq('id', order.id).is('payment_ref', null);
  await syncSubscription(await stripe<Obj>('GET', `/subscriptions/${subId}`), false);
  // plan credits for this period (yearly plans: the first month now, the rest monthly from the billing cron)
  await grantOnce(userId, product.monthlyCredits, 'subscription', `${product.name.en} · credits`, invoiceId);
  const line = obj((obj(inv.lines).data as Obj[] | undefined)?.[0]);
  const period = obj(line.period);
  const { pi: invoicePi, charge } = await invoicePaymentOf(invoiceId);
  // Stripe's official receipt: the charge receipt, else the hosted invoice page
  const receiptUrl = str(charge.receipt_url) ?? str(inv.hosted_invoice_url);
  if (first && order && receiptUrl) await db().from('billing_orders').update({ receipt_url: receiptUrl }).eq('id', order.id);
  await issueInvoice({
    userId,
    orderId: order?.id ?? null,
    stripeRef: invoiceId,
    livemode,
    product,
    amountMinor: num(inv.amount_paid)!,
    currency: (str(inv.currency)?.toUpperCase() ?? 'USD') as Currency,
    paidAt: iso(num(obj(inv.status_transitions).paid_at)) ?? new Date().toISOString(),
    period: num(period.start) && num(period.end) ? { start: iso(num(period.start))!, end: iso(num(period.end))! } : undefined,
    payment: paymentOf(charge, invoicePi ?? invoiceId),
    receiptKind: first ? 'subscription' : 'renewal',
    consentAt: order?.consent_at,
    termsVersion: order?.terms_version,
    receiptUrl,
    listAmountMinor: product.amountMinor,
  });
  return 'invoice_paid';
}

const SUB_STATUS: Record<string, 'active' | 'trialing' | 'past_due' | 'canceled'> = {
  active: 'active', trialing: 'trialing', past_due: 'past_due', unpaid: 'past_due', incomplete: 'past_due', canceled: 'canceled', incomplete_expired: 'canceled', paused: 'past_due',
};

async function syncSubscription(s: Obj, deleted: boolean): Promise<string> {
  const meta = obj(s.metadata);
  const userId = str(meta.user_id);
  if (!userId) return 'no_metadata';
  const sb = db();
  const { data: row } = await sb.from('subscriptions').select('stripe_subscription_id, internal').eq('user_id', userId).maybeSingle();
  // an old, replaced subscription must not overwrite the current one
  if (row?.stripe_subscription_id && row.stripe_subscription_id !== s.id && deleted) return 'stale';
  const status = deleted ? 'canceled' : SUB_STATUS[String(s.status)] ?? 'past_due';
  const item = obj((obj(s.items).data as Obj[] | undefined)?.[0]);
  const price = obj(item.price);
  const ended = deleted || status === 'canceled';
  // API 2025-03-31.basil: the billing period is on the subscription item
  const periodEnd = iso(num(item.current_period_end) ?? num(s.current_period_end));
  // an internal account (the owner's own) that tested a Stripe plan goes back to its permanent plan, not to Free
  const afterEnd = row?.internal ? INTERNAL_PLAN : 'free';
  await sb
    .from('subscriptions')
    .update({
      plan_id: ended ? afterEnd : ((str(meta.plan_id) ?? 'free') as 'basic'),
      interval: (str(meta.interval) === 'year' ? 'year' : 'month') as 'month' | 'year',
      status: ended ? 'active' : status, // back on the free plan, which is always active
      cancel_at_period_end: Boolean(s.cancel_at_period_end),
      current_period_end: ended ? new Date(Date.now() + 100 * 365 * 864e5).toISOString() : periodEnd ?? new Date().toISOString(),
      trial_end: iso(num(s.trial_end)) ?? null,
      price_minor: ended ? null : num(price.unit_amount) ?? null,
      currency: ended ? null : str(price.currency)?.toUpperCase() ?? null,
      stripe_customer_id: idOf(s.customer) ?? null,
      stripe_subscription_id: ended ? null : String(s.id),
    })
    .eq('user_id', userId);
  return ended ? 'subscription_ended' : 'subscription_synced';
}

/** The order record a refunded charge belongs to: one-off packs are keyed by PaymentIntent, plans by invoice. */
async function originalDocFor(pi: string | undefined) {
  if (!pi) return null;
  const byPi = await db().from('billing_documents').select('*').eq('stripe_ref', pi).eq('kind', 'invoice').maybeSingle();
  if (byPi.data) return byPi.data;
  // API 2025-03-31.basil has no charge.invoice: find the invoice this PaymentIntent paid
  const list = await stripe<{ data: Obj[] }>('GET', '/invoice_payments', { payment: { type: 'payment_intent', payment_intent: pi }, limit: 1 });
  const invoiceId = idOf(list.data[0]?.invoice);
  if (!invoiceId) return null;
  const byInvoice = await db().from('billing_documents').select('*').eq('stripe_ref', invoiceId).eq('kind', 'invoice').maybeSingle();
  return byInvoice.data;
}

async function onChargeRefunded(charge: Obj, livemode: boolean): Promise<string> {
  const pi = idOf(charge.payment_intent);
  if (!pi) return 'no_ref';
  const original = await originalDocFor(pi);
  if (!original) return 'no_invoice';
  const refunds = await stripe<{ data: Obj[] }>('GET', '/refunds', { charge: String(charge.id), limit: 100 });
  let issued = 0;
  for (const r of refunds.data) {
    if (r.status !== 'succeeded' || !num(r.amount)) continue;
    const before = await db().from('billing_documents').select('id', { count: 'exact', head: true }).eq('stripe_ref', String(r.id));
    if ((before.count ?? 0) > 0) continue;
    await issueCreditNote({ original, refundId: String(r.id), amountMinor: num(r.amount)!, livemode, at: iso(num(r.created)), receiptUrl: str(charge.receipt_url) });
    issued++;
  }
  // Refund policy 8.2: credits from a refunded purchase are removed (once per refund, never below zero)
  let removed = 0;
  for (const r of refunds.data) {
    if (r.status !== 'succeeded' || !num(r.amount)) continue;
    removed += await takeBackCredits(original, String(r.id), num(r.amount)!, 'Refund');
  }
  return `credit_notes:${issued},credits_removed:${removed}`;
}

/** Removes the share of a payment's credits that a refund (re_…) or lost dispute (du_…) covers. Idempotent per Stripe id. */
async function takeBackCredits(original: { user_id: string; stripe_ref: string | null; total_minor: number }, ref: string, amountMinor: number, label: string): Promise<number> {
  if (!original.stripe_ref) return 0;
  const { data: grant } = await db().from('credit_ledger').select('amount').eq('user_id', original.user_id).eq('ref', original.stripe_ref).in('kind', ['purchase', 'subscription']).maybeSingle();
  const granted = grant?.amount ?? 0;
  if (granted <= 0) return 0;
  const share = Math.min(granted, Math.round((granted * Math.min(amountMinor, original.total_minor)) / original.total_minor));
  if (share <= 0) return 0;
  const { data, error } = await db().rpc('revoke_purchase_credits', { p_user: original.user_id, p_amount: share, p_ref: ref, p_description: `${label} · credits removed` });
  if (error) throw error;
  return Number(data ?? 0);
}

/**
 * Disputes. Under Managed Payments Stripe answers disputes itself; we alert the admins (critical, once per dispute) and,
 * when a dispute is lost, take back that payment's credits like a refund.
 */
async function onDispute(d: Obj, closed: boolean, livemode: boolean): Promise<string> {
  const id = String(d.id ?? '');
  const status = str(d.status) ?? '';
  const pi = idOf(d.payment_intent);
  const amount = num(d.amount) ?? 0;
  const currency = (str(d.currency) ?? '').toUpperCase();
  const original = await originalDocFor(pi);
  await db().rpc('raise_admin_alert', {
    p_kind: 'payment_dispute',
    p_severity: closed ? (status === 'lost' ? 'critical' : 'info') : 'critical',
    p_title: closed ? `Dispute closed: ${status} (${(amount / 100).toFixed(2)} ${currency})` : `New payment dispute (${(amount / 100).toFixed(2)} ${currency}): ${str(d.reason) ?? 'no reason'}`,
    p_details: { dispute: id, status, reason: str(d.reason) ?? null, livemode, invoice: original?.number ?? null, user: original?.user_id ?? null } as Json,
    p_dedupe: `dispute:${id}:${closed ? 'closed' : 'created'}`,
  });
  if (closed && status === 'lost' && original) {
    const removed = await takeBackCredits(original, id, amount, 'Dispute lost');
    return `dispute_lost,credits_removed:${removed}`;
  }
  return closed ? `dispute_closed:${status}` : 'dispute_alerted';
}

// ------------------------------------------------------------------------------------------ helpers

/**
 * The saved Stripe customer, if it exists under the current key. A customer made in test mode does not exist in
 * live mode (Stripe answers 404 resource_missing): it is forgotten, Checkout makes a new one from the email, and
 * the webhook saves that one. Any other error keeps the saved id (Checkout then reports it as usual).
 */
export async function usableCustomer(userId: string, id: string | null): Promise<string | null> {
  if (!id) return null;
  try {
    const c = await stripe<{ deleted?: boolean }>('GET', `/customers/${id}`);
    if (!c.deleted) return id;
  } catch (e) {
    if (!(e instanceof StripeError && e.status === 404)) return id;
  }
  await db().from('subscriptions').update({ stripe_customer_id: null }).eq('user_id', userId).eq('stripe_customer_id', id);
  console.warn('[billing] saved Stripe customer not found under this key, using the email instead');
  return null;
}

async function rememberCustomer(userId: string, customer: string | undefined, name: string | undefined, country: string | undefined) {
  const sb = db();
  if (customer) await sb.from('subscriptions').update({ stripe_customer_id: customer }).eq('user_id', userId).is('stripe_customer_id', null);
  const { data: prof } = await sb.from('billing_profiles').select('full_name, country').eq('user_id', userId).maybeSingle();
  const patch: { full_name?: string; country?: string } = {};
  if (!prof?.full_name && name) patch.full_name = name.slice(0, 120);
  if (!prof?.country && country && /^[A-Z]{2}$/.test(country)) patch.country = country;
  if (Object.keys(patch).length) await sb.from('billing_profiles').upsert({ user_id: userId, ...patch, updated_at: new Date().toISOString() });
}

/** Adds credits once per Stripe payment: the ledger allows one row per (kind, ref). */
async function grantOnce(userId: string, amount: number, kind: 'purchase' | 'subscription', description: string, ref: string) {
  if (amount <= 0) return;
  const { error } = await db().rpc('grant_credits', { p_user: userId, p_amount: amount, p_kind: kind, p_description: description, p_ref: ref });
  if (error && error.code !== '23505') throw error;
}

function paymentOf(charge: Obj, transactionId: string): BillingDoc['payment'] {
  const card = obj(obj(charge.payment_method_details).card);
  return { brand: str(card.brand), last4: str(card.last4), transactionId };
}

async function customerOf(userId: string) {
  const sb = db();
  const [{ data: prof }, { data: bp }, auth] = await Promise.all([
    sb.from('profiles').select('display_name, locale').eq('user_id', userId).maybeSingle(),
    sb.from('billing_profiles').select('*').eq('user_id', userId).maybeSingle(),
    sb.auth.admin.getUserById(userId),
  ]);
  const email = auth.data.user?.email ?? '';
  return {
    locale: (prof?.locale === 'ar' ? 'ar' : 'en') as Locale,
    customer: {
      name: bp?.full_name || prof?.display_name || email,
      email,
      ...(bp?.country ? { country: bp.country } : {}),
      ...(bp?.company_name ? { companyName: bp.company_name } : {}),
      ...(bp?.company_address ? { companyAddress: bp.company_address } : {}),
    },
  };
}

/** What is stored with a document: everything the PDF needs except the number, date and link (from the row). */
export type DocSnapshot = Omit<BillingDoc, 'number' | 'issuedAt' | 'verifyUrl' | 'original'>;

export const verifyUrlFor = (token: string) => `${siteUrl()}/verify/${token}`;

export function docFromRow(row: { kind: string; number: string; issued_at: string; verify_token: string; snapshot: Json }, original?: { number: string; issued_at: string } | null): BillingDoc {
  const snap = row.snapshot as unknown as DocSnapshot;
  return {
    ...snap,
    kind: row.kind as BillingDoc['kind'],
    number: row.number,
    issuedAt: row.issued_at,
    verifyUrl: verifyUrlFor(row.verify_token),
    ...(original ? { original: { number: original.number, issuedAt: original.issued_at } } : {}),
  };
}

function lineFor(product: Product, amountMinor: number): BillingLine {
  const detail: L10nText =
    product.kind === 'credits'
      ? { en: `${product.credits.toLocaleString('en')} credits added to your account`, ar: `إضافة ${product.credits.toLocaleString('en')} رصيد إلى حسابك` }
      : { en: `${product.monthlyCredits.toLocaleString('en')} credits each month`, ar: `${product.monthlyCredits.toLocaleString('en')} رصيد كل شهر` };
  return { description: product.name, detail, quantity: 1, unitAmount: amountMinor, amount: amountMinor };
}

export const money = (minor: number, currency: string, locale: Locale) =>
  new Intl.NumberFormat(locale === 'ar' ? 'ar-u-nu-latn' : 'en-GB', { style: 'currency', currency }).format(minor / 100);

async function issueInvoice(a: {
  userId: string;
  orderId: string | null;
  stripeRef: string;
  livemode: boolean;
  product: Product;
  amountMinor: number;
  currency: Currency;
  paidAt: string;
  period?: { start: string; end: string };
  payment: BillingDoc['payment'];
  receiptKind: 'credits' | 'subscription' | 'renewal';
  consentAt?: string | null;
  termsVersion?: string | null;
  receiptUrl?: string;
  /** our price of the product; `amountMinor` is what Stripe charged (incl. any tax it added) */
  listAmountMinor: number;
}) {
  const sb = db();
  const { data: existing } = await sb.from('billing_documents').select('id').eq('stripe_ref', a.stripeRef).maybeSingle();
  if (existing) return; // already issued (and emailed) for this payment
  const { locale, customer } = await customerOf(a.userId);
  const snapshot: DocSnapshot = {
    kind: 'invoice',
    paidAt: a.paidAt,
    ...(a.period ? { period: a.period } : {}),
    currency: a.currency,
    lines: [lineFor(a.product, a.listAmountMinor)],
    total: a.amountMinor,
    customer,
    payment: a.payment,
    ...(a.receiptUrl ? { receiptUrl: a.receiptUrl } : {}),
  };
  const { data: doc, error } = await sb.rpc('issue_billing_document', {
    p_kind: 'invoice', p_livemode: a.livemode, p_user: a.userId, p_order: a.orderId as string, p_original: null as unknown as string,
    p_currency: a.currency, p_total: a.amountMinor, p_snapshot: snapshot as unknown as Json, p_stripe_ref: a.stripeRef,
  });
  if (error || !doc) throw error ?? new Error('issue_failed');
  const row = doc as unknown as { id: string; kind: string; number: string; issued_at: string; verify_token: string; snapshot: Json };
  await mailDocument(row, null, locale, customer.email, a.product.name, a.receiptKind, a.consentAt ?? undefined, a.termsVersion ?? undefined).catch((e) =>
    console.warn('[billing] receipt email not sent', row.number, (e as Error).message?.slice(0, 120)),
  );
}

async function issueCreditNote(a: { original: { id: string; user_id: string; order_id: string | null; currency: string; number: string; issued_at: string; snapshot: Json }; refundId: string; amountMinor: number; livemode: boolean; at?: string; receiptUrl?: string }) {
  const snapOrig = a.original.snapshot as unknown as DocSnapshot;
  const { locale, customer } = await customerOf(a.original.user_id);
  const base = snapOrig.lines[0];
  const snapshot: DocSnapshot = {
    kind: 'credit_note',
    currency: a.original.currency as Currency,
    lines: [{ description: { en: `Refund — ${base?.description.en ?? 'payment'}`, ar: `استرداد — ${base?.description.ar ?? 'دفعة'}` }, quantity: 1, unitAmount: a.amountMinor, amount: a.amountMinor }],
    total: a.amountMinor,
    customer,
    payment: { ...snapOrig.payment, transactionId: a.refundId },
    reason: { en: 'Refund of the original order (refunded by Stripe)', ar: 'استرداد مبلغ الطلب الأصلي (أعاده Stripe)' },
    ...(a.receiptUrl ? { receiptUrl: a.receiptUrl } : {}),
  };
  const { data: doc, error } = await db().rpc('issue_billing_document', {
    p_kind: 'credit_note', p_livemode: a.livemode, p_user: a.original.user_id, p_order: a.original.order_id as string, p_original: a.original.id,
    p_currency: a.original.currency, p_total: a.amountMinor, p_snapshot: snapshot as unknown as Json, p_stripe_ref: a.refundId,
  });
  if (error || !doc) throw error ?? new Error('issue_failed');
  const row = doc as unknown as { id: string; kind: string; number: string; issued_at: string; verify_token: string; snapshot: Json };
  await mailDocument(row, { number: a.original.number, issued_at: a.original.issued_at }, locale, customer.email).catch((e) =>
    console.warn('[billing] credit note email not sent', row.number, (e as Error).message?.slice(0, 120)),
  );
}

/** Renders the PDF from the stored snapshot and emails it. Also used by the admin "resend". */
export async function mailDocument(
  row: { id: string; kind: string; number: string; issued_at: string; verify_token: string; snapshot: Json },
  original: { number: string; issued_at: string } | null,
  locale: Locale,
  to: string,
  name?: L10nText,
  receiptKind: 'credits' | 'subscription' | 'renewal' = 'credits',
  consentAt?: string,
  termsVersion?: string,
) {
  if (!to) return;
  const [{ renderBillingPdf }, { sendEmail }, { renderLayout }, tpl] = await Promise.all([
    import('./pdf'),
    import('@/lib/server/email/resend'),
    import('@/lib/server/email/templates'),
    import('@/lib/server/email/billing-templates'),
  ]);
  const doc = docFromRow(row, original);
  const pdf = await renderBillingPdf(doc);
  const amountText = money(doc.total, doc.currency, locale);
  const url = `${siteUrl()}${pathPrefix(locale)}/app/settings/billing#invoices`;
  const content =
    doc.kind === 'invoice'
      ? tpl.receiptEmail(locale, {
          name: doc.customer.name,
          kind: receiptKind,
          description: name ?? doc.lines[0]!.description,
          amountText,
          recordNumber: doc.number,
          paidAt: doc.paidAt ?? doc.issuedAt,
          recordUrl: url,
          ...(doc.receiptUrl ? { stripeReceiptUrl: doc.receiptUrl } : {}),
          ...(consentAt ? { immediateAccessConsent: { at: consentAt } } : {}),
          ...(termsVersion ? { terms: { version: termsVersion, url: termsUrlFor(termsVersion, locale) } } : {}),
        })
      : tpl.creditNoteEmail(locale, { name: doc.customer.name, creditNoteNumber: doc.number, invoiceNumber: original?.number ?? '', amountText, url, ...(doc.receiptUrl ? { stripeReceiptUrl: doc.receiptUrl } : {}) });
  const mail = renderLayout(locale, siteUrl(), content);
  await sendEmail(
    {
      to,
      subject: mail.subject,
      html: mail.html,
      text: mail.text,
      idempotencyKey: `billing-doc:${row.id}`,
      attachments: [{ filename: `${doc.number}.pdf`, content: pdf, contentType: 'application/pdf' }],
      tags: { kind: doc.kind },
    },
    15_000,
  );
}

/** Cancel at the end of the paid period (or undo that). Returns the new cancel flag. */
export async function setCancelAtPeriodEnd(userId: string, cancel: boolean): Promise<{ ok: true; cancelAtPeriodEnd: boolean; periodEnd: string } | { ok: false; code: string }> {
  const { data: sub } = await db().from('subscriptions').select('stripe_subscription_id').eq('user_id', userId).maybeSingle();
  if (!sub?.stripe_subscription_id) return { ok: false, code: 'no_subscription' };
  const s = await stripe<Obj>('POST', `/subscriptions/${sub.stripe_subscription_id}`, { cancel_at_period_end: cancel });
  await syncSubscription(s, false);
  const item = obj((obj(s.items).data as Obj[] | undefined)?.[0]);
  return { ok: true, cancelAtPeriodEnd: Boolean(s.cancel_at_period_end), periodEnd: iso(num(item.current_period_end) ?? num(s.current_period_end)) ?? '' };
}
