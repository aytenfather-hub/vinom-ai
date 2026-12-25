import 'server-only';
import { createServiceClient } from '@/lib/supabase/admin';
import { integrations } from '@/lib/env';
import * as replicate from './replicate';
import * as fal from './fal';
import * as elevenlabs from './elevenlabs';
import { ProviderError, type GenRequest, type ProviderId, type Route, type SubmitResult } from './types';
import { balanceSignal, noteBalance, blockedProviders } from './provider-health';

/**
 * Provider router. Routes come from `model_routes` (admin-editable) in priority order; the cheapest
 * provider is priority 0. A route is skipped when its provider is switched off, has no key on this
 * server, or is cooling down after an error. Provider-level failures (no balance, key refused, down,
 * rate-limited) put the provider on cooldown, raise an admin alert and fall through to the next route;
 * a request the model itself rejects fails at once (no point paying a second provider for it).
 */
export interface Attempt {
  provider: ProviderId;
  error: string;
  kind: string;
}

const configured = (p: ProviderId) => {
  const i = integrations();
  return p === 'replicate' ? i.replicate : p === 'fal' ? i.fal : i.elevenlabs;
};

export async function routesFor(model: string): Promise<Route[]> {
  const sb = createServiceClient();
  const { data, error } = await sb
    .from('model_routes')
    .select('model_slug, provider_id, provider_model, provider_model_with_image, priority, versioned, enabled, providers!inner(enabled, unavailable_until)')
    .eq('model_slug', model)
    .eq('enabled', true)
    .order('priority');
  if (error) throw error;
  const now = Date.now();
  // the owner's pause switches (providers.<id>_paused) and, flag providers.auto_maintenance, providers out of credit:
  // skipped like one that is switched off
  const paused = await blockedProviders();
  return (data ?? [])
    .filter((r) => {
      const p = r.providers as unknown as { enabled: boolean; unavailable_until: string | null };
      return p.enabled && !paused.has(r.provider_id as ProviderId) && !(p.unavailable_until && Date.parse(p.unavailable_until) > now) && configured(r.provider_id as ProviderId);
    })
    .map((r) => ({
      model: r.model_slug,
      provider: r.provider_id as ProviderId,
      providerModel: r.provider_model,
      providerModelWithImage: r.provider_model_with_image,
      priority: r.priority,
      versioned: r.versioned,
    }));
}

export async function cooldown(provider: ProviderId, seconds: number, error: string) {
  if (seconds <= 0) return;
  await createServiceClient().rpc('provider_cooldown', { p_provider: provider, p_seconds: seconds, p_error: error });
}

function submitOne(route: Route, req: GenRequest, webhookBase: string | null): Promise<SubmitResult> {
  switch (route.provider) {
    case 'replicate':
      return replicate.submit(route, req, webhookBase ? `${webhookBase}/api/hooks/replicate` : null);
    case 'fal':
      return fal.submit(route, req, webhookBase ? `${webhookBase}/api/hooks/fal` : null);
    case 'elevenlabs':
      return elevenlabs.run(route, req);
  }
}

/** Try the routes in order. Returns the first success, or throws the last error with every attempt. */
export async function submitWithFallback(routes: Route[], req: GenRequest, webhookBase: string | null) {
  const attempts: Attempt[] = [];
  for (const route of routes) {
    try {
      const result = await submitOne(route, req, webhookBase).catch(async (e: unknown) => {
        // a short, named throttle wait: wait it out once on the same route instead of failing over
        if (e instanceof ProviderError && e.kind === 'rate_limited' && e.retryAfterSec && e.retryAfterSec <= 12) {
          await new Promise((r) => setTimeout(r, (e.retryAfterSec! + 1) * 1000));
          return submitOne(route, req, webhookBase);
        }
        throw e;
      });
      if (attempts.length) console.warn('[gen] fell back to', route.provider, 'after', attempts.map((a) => `${a.provider}:${a.kind}`).join(', '));
      if (route.provider !== 'elevenlabs') void noteBalance(route.provider, 'ok', { source: 'job' }); // a job accepted: not empty
      return { route, result, attempts };
    } catch (e) {
      const err = e instanceof ProviderError ? e : new ProviderError('unavailable', route.provider, (e as Error).message);
      attempts.push({ provider: route.provider, error: err.message.slice(0, 300), kind: err.kind });
      console.warn('[gen] provider error', route.provider, err.kind, err.status ?? '', err.message.slice(0, 200));
      const signal = route.provider === 'elevenlabs' ? null : balanceSignal(err.kind, route.provider, err.message);
      if (signal) await noteBalance(route.provider, signal, { source: signal === 'low' ? 'throttle' : 'job', detail: err.message });
      if (err.fallback) {
        await cooldown(route.provider, err.cooldownSec, `${err.kind}: ${err.message}`).catch(() => undefined);
        continue;
      }
      throw Object.assign(err, { attempts });
    }
  }
  throw Object.assign(new ProviderError('unavailable', routes[0]?.provider ?? 'replicate', 'No provider is available right now.'), { attempts });
}
