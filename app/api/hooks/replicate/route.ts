import { NextResponse } from 'next/server';
import { isRealData } from '@/lib/env';
import { createServiceClient } from '@/lib/supabase/admin';
import { verifyWebhook, WebhookVerifyError } from '@/lib/server/email/webhook';
import { webhookSecret, toPoll } from '@/lib/server/gen/replicate';
import { applyPoll, rowByExternal } from '@/lib/server/gen/engine';

/**
 * Replicate "completed" webhook. Signed with Standard Webhooks (webhook-id / -timestamp / -signature);
 * the signing secret is read from Replicate with the API token. Each event is processed once
 * (webhook_events); the status is re-applied idempotently, and polling covers lost deliveries.
 */
const MAX_BODY = 2 * 1024 * 1024;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function POST(req: Request) {
  if (!isRealData()) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  const body = await req.text();
  if (body.length > MAX_BODY) return NextResponse.json({ error: 'too_large' }, { status: 413 });
  let eventId: string;
  try {
    ({ id: eventId } = verifyWebhook(await webhookSecret(), req.headers, body));
  } catch (e) {
    if (e instanceof WebhookVerifyError) return NextResponse.json({ error: 'bad_signature' }, { status: 401 });
    console.error('[hooks/replicate] secret unavailable', (e as Error).message);
    return NextResponse.json({ error: 'unavailable' }, { status: 503 });
  }
  let pred: { id?: string; status?: string; output?: unknown; error?: unknown; logs?: string };
  try {
    pred = JSON.parse(body);
  } catch {
    return NextResponse.json({ error: 'bad_json' }, { status: 400 });
  }
  if (!pred.id || !pred.status) return NextResponse.json({ ok: true });

  const sb = createServiceClient();
  const { data: claim } = await sb.rpc('webhook_claim', { p_provider: 'replicate', p_event_id: eventId, p_type: `prediction.${pred.status}`, p_payload: { id: pred.id, status: pred.status } });
  if (claim === 'duplicate') return NextResponse.json({ ok: true, duplicate: true });

  try {
    // a very fast model can finish before we saved its job id: wait a moment for it
    let row = await rowByExternal('replicate', pred.id);
    for (let i = 0; !row && i < 3; i++) {
      await sleep(1500);
      row = await rowByExternal('replicate', pred.id);
    }
    if (!row) {
      await sb.rpc('webhook_finish', { p_provider: 'replicate', p_event_id: eventId, p_status: 'ignored', p_error: 'unknown prediction' });
      return NextResponse.json({ ok: true, ignored: true });
    }
    await applyPoll(row, toPoll(pred as Parameters<typeof toPoll>[0]));
    await sb.rpc('webhook_finish', { p_provider: 'replicate', p_event_id: eventId, p_status: 'processed' });
    return NextResponse.json({ ok: true });
  } catch (e) {
    await sb.rpc('webhook_finish', { p_provider: 'replicate', p_event_id: eventId, p_status: 'failed', p_error: (e as Error).message });
    return NextResponse.json({ error: 'failed' }, { status: 500 });
  }
}
