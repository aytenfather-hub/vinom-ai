import 'server-only';
import { serverSecret } from '@/lib/env';
import { replicateInput, extractUrls } from './inputs';
import { classifyHttp, ProviderError, type GenRequest, type PollResult, type Route, type Submitted } from './types';

/**
 * Replicate adapter. Official models run at POST /v1/models/{owner}/{name}/predictions;
 * community models (route.versioned) need their latest version id first (cached per process).
 * Completion arrives by signed webhook (/api/hooks/replicate) with a polling fallback.
 */
const API = 'https://api.replicate.com/v1';
const TIMEOUT_MS = 20_000;

function token() {
  try {
    return serverSecret('REPLICATE_API_TOKEN', 'replicate');
  } catch {
    throw new ProviderError('not_configured', 'replicate', 'REPLICATE_API_TOKEN is not set');
  }
}

async function call(path: string, init: RequestInit = {}) {
  let res: Response;
  try {
    res = await fetch(`${API}${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: 'no-store',
    });
  } catch (e) {
    if (e instanceof ProviderError) throw e;
    throw new ProviderError('unavailable', 'replicate', `network: ${(e as Error).message}`);
  }
  const text = await res.text();
  if (!res.ok) throw classifyHttp('replicate', res.status, text);
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new ProviderError('unavailable', 'replicate', 'bad JSON from provider');
  }
}

const versions = new Map<string, { id: string; at: number }>();
async function latestVersion(model: string) {
  const hit = versions.get(model);
  if (hit && Date.now() - hit.at < 6 * 3600_000) return hit.id;
  const m = await call(`/models/${model}`);
  const id = (m.latest_version as { id?: string } | undefined)?.id;
  if (!id) throw new ProviderError('invalid_input', 'replicate', `no version for ${model}`);
  versions.set(model, { id, at: Date.now() });
  return id;
}

type Prediction = { id: string; status: string; output?: unknown; error?: unknown; logs?: string; metrics?: { predict_time?: number } };

export function toPoll(p: Prediction): PollResult {
  switch (p.status) {
    case 'starting':
      return { status: 'queued', progress: 5 };
    case 'processing': {
      // many video models print "NN%" progress in their logs
      const m = [...(p.logs ?? '').matchAll(/(\d{1,3})%/g)].pop();
      return { status: 'running', progress: m ? Math.min(95, Number(m[1])) : 40 };
    }
    case 'succeeded': {
      const outputs = extractUrls(p.output);
      return outputs.length ? { status: 'succeeded', outputs } : { status: 'failed', error: 'The model returned no result.' };
    }
    case 'canceled':
      return { status: 'canceled' };
    default: {
      const err = typeof p.error === 'string' ? p.error : 'The model could not finish this request.';
      return { status: 'failed', error: err.slice(0, 400) };
    }
  }
}

export async function submit(route: Route, req: GenRequest, webhookUrl: string | null): Promise<Submitted> {
  const input = replicateInput(route, req);
  const body: Record<string, unknown> = { input };
  if (webhookUrl) {
    body.webhook = webhookUrl;
    body.webhook_events_filter = ['completed'];
  }
  let pred: Prediction;
  if (route.versioned) {
    body.version = await latestVersion(route.providerModel);
    pred = (await call('/predictions', { method: 'POST', body: JSON.stringify(body) })) as unknown as Prediction;
  } else {
    pred = (await call(`/models/${route.providerModel}/predictions`, { method: 'POST', body: JSON.stringify(body) })) as unknown as Prediction;
  }
  if (!pred.id) throw new ProviderError('unavailable', 'replicate', 'no prediction id');
  return { mode: 'async', externalId: pred.id, providerModel: route.providerModel, meta: {} };
}

export async function poll(externalId: string): Promise<PollResult> {
  return toPoll((await call(`/predictions/${encodeURIComponent(externalId)}`)) as unknown as Prediction);
}

export async function cancel(externalId: string): Promise<void> {
  await call(`/predictions/${encodeURIComponent(externalId)}/cancel`, { method: 'POST' }).catch(() => undefined);
}

/** Signing secret for webhooks (account-level; fetched with the API token, cached per process). */
let secret: { v: string; at: number } | null = null;
export async function webhookSecret(): Promise<string> {
  if (secret && Date.now() - secret.at < 3600_000) return secret.v;
  const r = await call('/webhooks/default/secret');
  const key = typeof r.key === 'string' ? r.key : '';
  if (!key) throw new ProviderError('unauthorized', 'replicate', 'no webhook secret');
  secret = { v: key, at: Date.now() };
  return key;
}
