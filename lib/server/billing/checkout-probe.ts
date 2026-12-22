import 'server-only';
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { packProduct, planProduct, type Product } from './catalog';
import { checkoutSessionParams } from './service';
import { describeStripeError, isLiveKey, stripe, StripeError } from './stripe';

/**
 * Start-up checkout probe, Stripe TEST keys only (never with a live key). Once per build, in its first 20 minutes,
 * it opens one Checkout Session per payment kind with exactly the request a buyer's click sends
 * (checkoutSessionParams), then expires it at once: nothing can be paid, no order row, no customer.
 * If a kind fails, it tries again leaving out one setting at a time and logs which ones let the page open.
 * Each call has an idempotency key tied to the build, so a restart of the same build does not open new sessions.
 * Logs `[checkout-probe] …` lines: no key, no email.
 */
type Params = Record<string, unknown>;
type Variant = { label: string; drop: (p: Params) => Params };

const without = (p: Params, ...keys: string[]) => Object.fromEntries(Object.entries(p).filter(([k]) => !keys.includes(k)));
const editPrice = (p: Params, f: (pd: Params) => Params): Params => {
  const items = p.line_items as { quantity: number; price_data: Params }[];
  return { ...p, line_items: items.map((i) => ({ ...i, price_data: f(i.price_data) })) };
};

export const PROBE_VARIANTS: Variant[] = [
  { label: 'managed_payments', drop: (p) => without(p, 'managed_payments') },
  { label: 'custom_text', drop: (p) => without(p, 'custom_text') },
  { label: 'billing_address_collection', drop: (p) => without(p, 'billing_address_collection') },
  { label: 'customer_creation', drop: (p) => without(p, 'customer_creation') },
  { label: 'customer_email', drop: (p) => without(p, 'customer_email') },
  { label: 'locale', drop: (p) => without(p, 'locale') },
  { label: 'expires_at', drop: (p) => without(p, 'expires_at') },
  { label: 'payment_intent_data/subscription_data', drop: (p) => without(p, 'payment_intent_data', 'subscription_data') },
  { label: 'tax_behavior', drop: (p) => editPrice(p, (pd) => without(pd, 'tax_behavior')) },
  {
    label: 'tax_code',
    drop: (p) => editPrice(p, (pd) => ({ ...pd, product_data: without(pd.product_data as Params, 'tax_code') })),
  },
];

export const PROBE_PRODUCTS: { label: string; product: Product | null }[] = [
  { label: 'credits/pack-500', product: packProduct('pack-500') },
  { label: 'subscription/basic/month', product: planProduct('basic', 'month') },
  { label: 'subscription/ultimate/year', product: planProduct('ultimate', 'year') },
];

const PROBE_WINDOW_MS = 20 * 60 * 1000;

/** The build's id and time (.next/BUILD_ID), or null when it cannot be read. */
function buildInfo(): { id: string; atMs: number } | null {
  try {
    const f = join(process.cwd(), '.next', 'BUILD_ID');
    return { id: readFileSync(f, 'utf8').trim().slice(0, 40), atMs: statSync(f).mtimeMs };
  } catch {
    return null;
  }
}

async function tryOpen(params: Params, key: string): Promise<{ ok: true; host: string } | { ok: false; error: string; idem: boolean }> {
  try {
    const s = await stripe<{ id: string; url: string }>('POST', '/checkout/sessions', params as never, { idempotencyKey: key });
    // close it at once: nobody can pay a probe session (an already-expired one answers an error we ignore)
    await stripe('POST', `/checkout/sessions/${s.id}/expire`).catch(() => null);
    let host = '-';
    try {
      host = new URL(s.url).host;
    } catch {}
    return { ok: true, host };
  } catch (e) {
    if (e instanceof StripeError) return { ok: false, error: describeStripeError(e), idem: e.detail.type === 'idempotency_error' };
    return { ok: false, error: e instanceof Error ? e.message.slice(0, 120) : 'error', idem: false };
  }
}

export async function runCheckoutProbe(log: (line: string) => void = console.log, nowMs = Date.now()): Promise<'skipped' | 'done'> {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key || isLiveKey(key)) return 'skipped'; // test keys only
  const build = buildInfo();
  if (!build) {
    log('[checkout-probe] skipped: build id not readable');
    return 'skipped';
  }
  if (nowMs - build.atMs > PROBE_WINDOW_MS) return 'skipped'; // only right after a deploy
  for (const { label, product } of PROBE_PRODUCTS) {
    if (!product) {
      log(`[checkout-probe] ${label} FAILED: unknown product`);
      continue;
    }
    const params = checkoutSessionParams(product, {
      orderId: `probe-${build.id}`,
      userId: 'checkout-probe',
      email: 'checkout-probe@vinomai.com',
      customerId: null,
      locale: 'en',
      nowMs: build.atMs + PROBE_WINDOW_MS, // fixed per build, so a restart sends the same request (same idempotency result)
    }) as Params;
    const base = `probe:${build.id}:${label}`;
    const r = await tryOpen(params, base);
    if (r.ok) {
      log(`[checkout-probe] ${label} OK opens=${r.host}`);
      continue;
    }
    if (r.idem) {
      log(`[checkout-probe] ${label} skipped: already probed for this build`);
      continue;
    }
    log(`[checkout-probe] ${label} FAILED ${r.error}`);
    const helps: string[] = [];
    for (const v of PROBE_VARIANTS) {
      const rv = await tryOpen(v.drop(params), `${base}:without:${v.label}`);
      if (rv.ok) helps.push(v.label);
    }
    log(`[checkout-probe] ${label} opens when leaving out: ${helps.length ? helps.join(', ') : 'none of the single settings tried'}`);
  }
  return 'done';
}
