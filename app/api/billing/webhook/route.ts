import { NextResponse } from 'next/server';
import { handleStripeEvent } from '@/lib/server/billing/service';
import { verifyStripeSignature, webhookSecret, type StripeEvent } from '@/lib/server/billing/stripe';
import { NotConfiguredError } from '@/lib/env';

export const dynamic = 'force-dynamic';

/**
 * POST /api/billing/webhook — Stripe events. The raw body is checked against STRIPE_WEBHOOK_SECRET
 * (HMAC-SHA256, 5-minute window) before anything is read from it. Every handler is idempotent.
 */
export async function POST(req: Request) {
  let secret: string;
  try {
    secret = webhookSecret();
  } catch (e) {
    if (e instanceof NotConfiguredError) return NextResponse.json({ error: 'not_configured' }, { status: 503 });
    throw e;
  }
  const raw = await req.text();
  if (!verifyStripeSignature(raw, req.headers.get('stripe-signature'), secret)) return NextResponse.json({ error: 'bad_signature' }, { status: 400 });
  let ev: StripeEvent;
  try {
    ev = JSON.parse(raw) as StripeEvent;
  } catch {
    return NextResponse.json({ error: 'bad_json' }, { status: 400 });
  }
  // the key on this server decides the mode: a live event never reaches a test setup and the reverse
  const liveKey = /^(sk|rk)_live_/.test(process.env.STRIPE_SECRET_KEY ?? '');
  if (ev.livemode !== liveKey) return NextResponse.json({ received: true, result: 'mode_mismatch' });
  try {
    const result = await handleStripeEvent(ev);
    return NextResponse.json({ received: true, result });
  } catch (e) {
    console.error('[stripe-webhook]', ev.type, ev.id, e instanceof Error ? e.message.slice(0, 200) : e);
    return NextResponse.json({ error: 'handler_failed' }, { status: 500 }); // Stripe retries
  }
}
