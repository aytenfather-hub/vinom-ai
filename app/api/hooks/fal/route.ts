import { NextResponse } from 'next/server';
import { isRealData } from '@/lib/env';
import { createServiceClient } from '@/lib/supabase/admin';
import { verifyFalWebhook } from '@/lib/server/gen/fal';
import { extractUrls } from '@/lib/server/gen/inputs';
import { applyPoll, rowByExternal } from '@/lib/server/gen/engine';

/**
 * fal.ai webhook: ed25519 signature over request id, user id, timestamp and the body hash (keys from fal's JWKS).
 * Processed once per request id (webhook_events); polling covers lost deliveries.
 */
const MAX_BODY = 2 * 1024 * 1024;

export async function POST(req: Request) {
  if (!isRealData()) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  const body = await req.text();
  if (body.length > MAX_BODY) return NextResponse.json({ error: 'too_large' }, { status: 413 });
  let valid = false;
  try {
    valid = await verifyFalWebhook(req.headers, body);
  } catch (e) {
    console.error('[hooks/fal] verify unavailable', (e as Error).message);
    return NextResponse.json({ error: 'unavailable' }, { status: 503 });
  }
  if (!valid) return NextResponse.json({ error: 'bad_signature' }, { status: 401 });
  let evt: { request_id?: string; status?: string; payload?: unknown; error?: unknown };
  try {
    evt = JSON.parse(body);
  } catch {
    return NextResponse.json({ error: 'bad_json' }, { status: 400 });
  }
  const requestId = evt.request_id ?? req.headers.get('x-fal-webhook-request-id') ?? '';
  if (!requestId) return NextResponse.json({ ok: true });

  const sb = createServiceClient();
  const { data: claim } = await sb.rpc('webhook_claim', { p_provider: 'fal', p_event_id: requestId, p_type: `request.${evt.status ?? 'unknown'}`, p_payload: { request_id: requestId, status: evt.status ?? null } });
  if (claim === 'duplicate') return NextResponse.json({ ok: true, duplicate: true });
  try {
    const row = await rowByExternal('fal', requestId);
    if (!row) {
      await sb.rpc('webhook_finish', { p_provider: 'fal', p_event_id: requestId, p_status: 'ignored', p_error: 'unknown request' });
      return NextResponse.json({ ok: true, ignored: true });
    }
    const outputs = extractUrls(evt.payload);
    await applyPoll(row, evt.status === 'OK' && outputs.length ? { status: 'succeeded', outputs } : { status: 'failed', error: String(evt.error ?? 'The model could not finish this request.') });
    await sb.rpc('webhook_finish', { p_provider: 'fal', p_event_id: requestId, p_status: 'processed' });
    return NextResponse.json({ ok: true });
  } catch (e) {
    await sb.rpc('webhook_finish', { p_provider: 'fal', p_event_id: requestId, p_status: 'failed', p_error: (e as Error).message });
    return NextResponse.json({ error: 'failed' }, { status: 500 });
  }
}
