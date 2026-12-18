import 'server-only';
import { createHash, createPublicKey, verify as edVerify } from 'node:crypto';
import { serverSecret } from '@/lib/env';
import { falInput, extractUrls } from './inputs';
import { classifyHttp, ProviderError, type GenRequest, type PollResult, type Route, type Submitted } from './types';

/**
 * fal.ai adapter (fallback provider). Queue API: submit → status_url / response_url / cancel_url,
 * which we keep in generations.provider_meta (URLs only, never the key). Webhooks are ed25519-signed.
 */
const QUEUE = 'https://queue.fal.run';
const JWKS_URL = 'https://rest.alpha.fal.ai/.well-known/jwks.json';
const TIMEOUT_MS = 20_000;

function key() {
  try {
    return serverSecret('FAL_KEY', 'fal');
  } catch {
    throw new ProviderError('not_configured', 'fal', 'FAL_KEY is not set');
  }
}

/** Only fal's own queue host may be called with the key (meta URLs come from fal, but check anyway). */
function assertFalUrl(u: string) {
  const url = new URL(u);
  if (url.protocol !== 'https:' || url.hostname !== 'queue.fal.run') throw new ProviderError('invalid_input', 'fal', 'unexpected fal URL');
  return url.toString();
}

async function call(url: string, init: RequestInit = {}) {
  let res: Response;
  try {
    res = await fetch(url, {
      ...init,
      headers: { Authorization: `Key ${key()}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: 'no-store',
    });
  } catch (e) {
    if (e instanceof ProviderError) throw e;
    throw new ProviderError('unavailable', 'fal', `network: ${(e as Error).message}`);
  }
  const text = await res.text();
  if (!res.ok) throw classifyHttp('fal', res.status, text);
  try {
    return text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    throw new ProviderError('unavailable', 'fal', 'bad JSON from provider');
  }
}

export async function submit(route: Route, req: GenRequest, webhookUrl: string | null): Promise<Submitted> {
  const { endpoint, input } = falInput(route, req);
  const qs = webhookUrl ? `?fal_webhook=${encodeURIComponent(webhookUrl)}` : '';
  const r = await call(`${QUEUE}/${endpoint}${qs}`, { method: 'POST', body: JSON.stringify(input) });
  const id = typeof r.request_id === 'string' ? r.request_id : '';
  if (!id) throw new ProviderError('unavailable', 'fal', 'no request id');
  return {
    mode: 'async',
    externalId: id,
    providerModel: endpoint,
    meta: { status_url: r.status_url, response_url: r.response_url, cancel_url: r.cancel_url },
  };
}

export async function result(meta: Record<string, unknown>): Promise<PollResult> {
  const out = await call(assertFalUrl(String(meta.response_url)));
  const outputs = extractUrls(out);
  return outputs.length ? { status: 'succeeded', outputs } : { status: 'failed', error: 'The model returned no result.' };
}

export async function poll(meta: Record<string, unknown>): Promise<PollResult> {
  const s = await call(`${assertFalUrl(String(meta.status_url))}`);
  switch (s.status) {
    case 'IN_QUEUE':
      return { status: 'queued', progress: 5 };
    case 'IN_PROGRESS':
      return { status: 'running', progress: 40 };
    case 'COMPLETED':
      try {
        return await result(meta);
      } catch (e) {
        if (e instanceof ProviderError && e.kind === 'invalid_input') return { status: 'failed', error: e.message };
        throw e;
      }
    default:
      return { status: 'failed', error: String(s.error ?? 'The model could not finish this request.').slice(0, 400) };
  }
}

export async function cancel(meta: Record<string, unknown>): Promise<void> {
  if (!meta.cancel_url) return;
  await call(assertFalUrl(String(meta.cancel_url)), { method: 'PUT' }).catch(() => undefined);
}

// ---------------------------------------------------------------- webhook signature (ed25519, JWKS)
let jwks: { keys: string[]; at: number } | null = null;
async function falKeys(force = false) {
  if (!force && jwks && Date.now() - jwks.at < 24 * 3600_000) return jwks.keys;
  const res = await fetch(JWKS_URL, { signal: AbortSignal.timeout(10_000), cache: 'no-store' });
  if (!res.ok) throw new Error(`jwks ${res.status}`);
  const body = (await res.json()) as { keys?: { x?: string }[] };
  const keys = (body.keys ?? []).map((k) => k.x).filter((x): x is string => typeof x === 'string');
  jwks = { keys, at: Date.now() };
  return keys;
}

/** True when the request is a genuine, fresh fal webhook for this body. */
export async function verifyFalWebhook(headers: Headers, rawBody: string): Promise<boolean> {
  const requestId = headers.get('x-fal-webhook-request-id');
  const userId = headers.get('x-fal-webhook-user-id');
  const ts = headers.get('x-fal-webhook-timestamp');
  const sig = headers.get('x-fal-webhook-signature');
  if (!requestId || !userId || !ts || !sig || !/^[0-9a-f]+$/i.test(sig)) return false;
  if (Math.abs(Date.now() / 1000 - Number(ts)) > 300) return false;
  const msg = Buffer.from([requestId, userId, ts, createHash('sha256').update(rawBody).digest('hex')].join('\n'));
  const sigBuf = Buffer.from(sig, 'hex');
  const check = (keys: string[]) =>
    keys.some((x) => {
      try {
        return edVerify(null, msg, createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x }, format: 'jwk' }), sigBuf);
      } catch {
        return false;
      }
    });
  if (check(await falKeys())) return true;
  return check(await falKeys(true)); // keys may have rotated
}
