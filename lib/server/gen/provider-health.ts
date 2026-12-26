import 'server-only';
import { createServiceClient } from '@/lib/supabase/admin';
import { hasFalBillingKey, integrations, serverSecret } from '@/lib/env';
import type { Json } from '@/lib/supabase/types';
import { featureOn } from './agents';
import type { ProviderId } from './types';

/**
 * Provider health: the owner's pause switches and each provider's balance state.
 *
 * Pause switch `providers.<id>_paused` (feature_flags; only replicate exists today): while on, every route on that
 * provider is skipped. A model whose every enabled route is on a paused provider shows "under maintenance" in the
 * studios and is refused before any charge; a model with a route elsewhere (Replicate first, fal backup) keeps
 * running there. Turning the switch off brings everything back as it was: nothing else is changed.
 *
 * Balance state (providers.config.balance): ok | low | empty | unknown. One admin alert (emailed by the alerts job)
 * each time a provider ENTERS low or empty; going back to ok re-arms it. Signals:
 *  - fal: its official billing API (GET https://api.fal.ai/v1/account/billing?expand=credits), at most every 30 min;
 *  - Replicate: it has no balance API. "low" = Replicate slows the account and says it is because of credit (it does
 *    that under $5), "empty" = 402 Insufficient credit;
 *  - any provider: a job refused for balance = empty; a job accepted after "empty" = ok again.
 * ElevenLabs keeps its own counter and alerts (quota.ts: monthly credits, alert at the admin's % and when used up).
 * Alerts, the fal check and the clearer customer message sit behind the switch providers.balance_guard.
 */
export const PROVIDER_IDS: ProviderId[] = ['replicate', 'fal', 'elevenlabs'];
export const pauseFlag = (p: ProviderId) => `providers.${p}_paused`;

/** Providers the owner has paused. A switch that cannot be read counts as off (the models keep their normal state). */
export async function pausedProviders(): Promise<Set<ProviderId>> {
  const on = await Promise.all(PROVIDER_IDS.map((p) => featureOn(pauseFlag(p)).catch(() => false)));
  return new Set(PROVIDER_IDS.filter((_, i) => on[i]));
}

/**
 * Automatic maintenance (flag `providers.auto_maintenance`): a provider that answered "out of credit" stays
 * blocked for AUTO_MAINTENANCE_MS after its last such answer, not only for the 30-minute cooldown. Without
 * this, every 30 minutes one customer pressed Generate, waited, and got a refund. Its models show
 * "under maintenance · back soon". It ends by itself (one try after 6 h), when a job on it succeeds, or when the
 * admin presses "Resume now" after a top-up (that clears the empty state). Pure part, tested.
 */
export const AUTO_MAINTENANCE_MS = 6 * 3600_000;
export interface ProviderState { id: ProviderId; enabled: boolean; unavailable_until: string | null; last_error: string | null; config: { balance?: Balance } | null }
export function outOfCreditProviders(rows: ProviderState[], now: number): Set<ProviderId> {
  const out = new Set<ProviderId>();
  for (const p of rows) {
    if (!p.enabled) continue;
    const cooling = !!p.unavailable_until && Date.parse(p.unavailable_until) > now;
    const b = p.config?.balance;
    const recentEmpty = b?.state === 'empty' && now - Date.parse(b.checkedAt ?? b.since ?? '') < AUTO_MAINTENANCE_MS;
    if ((cooling && /^no_balance/.test(p.last_error ?? '')) || recentEmpty) out.add(p.id);
  }
  return out;
}

/** Providers taken out right now: the owner's pause switches + (flag on) those out of credit. Cached 10 s. */
export async function blockedProviders(): Promise<Set<ProviderId>> {
  const c = gh.__vinomBlocked;
  if (c && Date.now() - c.at < 10_000) return c.set;
  const [paused, auto] = await Promise.all([pausedProviders(), featureOn('providers.auto_maintenance').catch(() => false)]);
  const set = new Set(paused);
  // a provider with no key on this server (e.g. a staging site without FAL_KEY) cannot run anything: its models are
  // under maintenance here, with that message, instead of "busy, try again in a few minutes"
  for (const id of unkeyedProviders(integrations())) set.add(id);
  if (auto) {
    const { data } = await createServiceClient().from('providers').select('id, enabled, unavailable_until, last_error, config');
    for (const id of outOfCreditProviders((data ?? []) as unknown as ProviderState[], Date.now())) set.add(id);
  }
  gh.__vinomBlocked = { at: Date.now(), set };
  return set;
}
/** Generation providers whose key is missing on this server. Pure, tested. */
export function unkeyedProviders(i: { replicate: boolean; fal: boolean; elevenlabs: boolean }): ProviderId[] {
  return (['replicate', 'fal', 'elevenlabs'] as const).filter((p) => !i[p]);
}
export function forgetBlockedProviders() { gh.__vinomBlocked = undefined; }

/** Customer messages (Arabic in lib/api/server-messages.ts). No charge was made / the credits came back. */
export const MAINTENANCE_MESSAGE = 'This model is under maintenance and will be back soon. No credits were used.';
export const MAINTENANCE_REFUND_MESSAGE = 'This model is under maintenance and will be back soon. Your credits were refunded.';

export type BalanceState = 'ok' | 'low' | 'empty' | 'unknown';
export interface Balance {
  state: BalanceState;
  amount?: number | null;
  currency?: string | null;
  /** where the state came from: billing_api | job | throttle */
  source: string;
  detail?: string;
  since: string;
  checkedAt: string;
}

const NAME: Record<ProviderId, string> = { replicate: 'Replicate', fal: 'fal.ai', elevenlabs: 'ElevenLabs' };

/** The alert for entering a state (null = no alert). Pure: tested. */
export function balanceAlert(provider: ProviderId, state: BalanceState, b: Pick<Balance, 'amount' | 'currency'> & { threshold?: number }) {
  const money = b.amount != null ? ` (${b.currency ?? 'USD'} ${b.amount.toFixed(2)})` : '';
  if (state === 'low') {
    const under = b.threshold != null ? ` under ${b.currency ?? 'USD'} ${b.threshold}` : provider === 'replicate' ? ' under $5 (Replicate is slowing the account)' : '';
    return { kind: 'provider_balance_low', severity: 'warning', title: `${NAME[provider]} credit is low${under}${money}: top it up soon` };
  }
  if (state === 'empty') {
    return {
      kind: 'provider_balance_empty',
      severity: 'critical',
      title: `${NAME[provider]} credit ran out${money}: its models fail until it is topped up (customers are refunded). To show them as under maintenance, turn on ${pauseFlag(provider)}`,
    };
  }
  return null;
}

/**
 * The next state from a new signal. Pure: tested. Replicate's "low" is only seen when it throttles, so once low it
 * goes back to ok only after a quiet day (a success in between does not prove the credit was topped up).
 */
export function nextBalanceState(prev: Balance | null, signal: BalanceState, now: number, source: string): BalanceState {
  if (signal !== 'ok') return signal;
  if (!prev) return 'ok';
  if (prev.state === 'low' && source === 'job' && now - Date.parse(prev.checkedAt) < 24 * 3600_000) return 'low';
  return 'ok';
}

async function readConfig(provider: ProviderId) {
  const { data } = await createServiceClient().from('providers').select('config').eq('id', provider).maybeSingle();
  return (data?.config as Record<string, unknown> | null) ?? {};
}

/** Record a balance signal; raise one alert when the provider enters low or empty. Never throws. */
export async function noteBalance(provider: ProviderId, signal: BalanceState, info: { source: string; amount?: number | null; currency?: string | null; detail?: string; threshold?: number } = { source: 'job' }) {
  try {
    const db = createServiceClient();
    const config = await readConfig(provider);
    const prev = (config.balance as Balance | undefined) ?? null;
    const now = Date.now();
    const state = nextBalanceState(prev, signal, now, info.source);
    // a quiet success while already ok: nothing to write (keeps job submits cheap)
    if (prev && prev.state === state && info.source === 'job' && state === 'ok') return state;
    const iso = new Date(now).toISOString();
    const entered = !prev || prev.state !== state;
    const balance: Balance = {
      state,
      amount: info.amount ?? (entered ? null : prev?.amount ?? null),
      currency: info.currency ?? prev?.currency ?? null,
      source: info.source,
      ...(info.detail ? { detail: info.detail.slice(0, 300) } : {}),
      since: entered ? iso : prev!.since,
      checkedAt: iso,
    };
    await db.from('providers').update({ config: { ...config, balance } as unknown as Json }).eq('id', provider);
    const guard = await featureOn('providers.balance_guard').catch(() => false);
    const alert = entered && guard ? balanceAlert(provider, state, { amount: balance.amount, currency: balance.currency, threshold: info.threshold }) : null;
    if (alert) {
      await db.rpc('raise_admin_alert', {
        p_kind: alert.kind,
        p_severity: alert.severity,
        p_title: alert.title,
        p_details: { provider, state, amount: balance.amount ?? null, currency: balance.currency ?? null, source: info.source, detail: info.detail?.slice(0, 300) ?? null } as Json,
        // one alert per entry into the state (since = the moment it entered)
        p_dedupe: `${alert.kind}:${provider}:${balance.since}`,
      });
    }
    return state;
  } catch (e) {
    console.warn('[provider-health] balance not recorded', provider, (e as Error).message);
    return null;
  }
}

/** The signal a provider error carries about the balance (null = none). Pure: tested. */
export function balanceSignal(kind: string, provider: ProviderId, message: string): BalanceState | null {
  if (kind === 'no_balance') return 'empty';
  // Replicate slows an account that is low on credit and says so; an ordinary throttle does not mention credit
  if (provider === 'replicate' && kind === 'rate_limited' && /credit|payment method/i.test(message)) return 'low';
  return null;
}

/** fal's own balance, from its billing API. Returns null when it cannot be read (no key, key lacks the permission). */
export async function readFalBalance(fetchImpl: typeof fetch = fetch): Promise<{ amount: number; currency: string } | { error: string } | null> {
  if (!integrations().fal) return null;
  try {
    const res = await fetchImpl('https://api.fal.ai/v1/account/billing?expand=credits', {
      // FAL_BILLING_KEY (optional, read-only preset) when set: a generation-only key gets 403 here
      headers: { Authorization: `Key ${serverSecret(hasFalBillingKey() ? 'FAL_BILLING_KEY' : 'FAL_KEY', 'fal')}` },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return { error: res.status === 401 || res.status === 403 ? `billing api ${res.status}: this key may not read the balance (add a read-only key as FAL_BILLING_KEY)` : `billing api ${res.status}` };
    const body = (await res.json()) as { credits?: { current_balance?: number; currency?: string } };
    const amount = Number(body.credits?.current_balance);
    if (!Number.isFinite(amount)) return { error: 'billing api: no credits in reply' };
    return { amount, currency: body.credits?.currency ?? 'USD' };
  } catch (e) {
    return { error: `billing api: ${(e as Error).message.slice(0, 120)}` };
  }
}

/** Low-balance line for fal, in US dollars (app_settings providers.fal_low_usd, default 10). */
async function falThreshold() {
  const { data } = await createServiceClient().rpc('setting_numeric', { p_key: 'providers.fal_low_usd' });
  const n = Number(data);
  return Number.isFinite(n) && n > 0 ? n : 10;
}

/** Site job: read fal's balance (at most every 30 min) and record it. Returns the state, or a skip reason. */
export async function checkFalBalance(fetchImpl: typeof fetch = fetch): Promise<string> {
  if (!(await featureOn('providers.balance_guard').catch(() => false))) return 'off';
  const config = await readConfig('fal');
  const prev = config.balance as Balance | undefined;
  if (prev && prev.source === 'billing_api' && Date.now() - Date.parse(prev.checkedAt) < 30 * 60_000) return 'fresh';
  // a key that may not read the balance: try again every 6 hours (or at once after a new deploy with FAL_BILLING_KEY)
  const errAt = typeof config.balanceErrorAt === 'string' ? Date.parse(config.balanceErrorAt) : 0;
  if (/40[13]/.test(String(config.balanceError ?? '')) && Date.now() - errAt < 6 * 3600_000 && !hasFalBillingKey()) return 'no_permission';
  const read = await readFalBalance(fetchImpl);
  if (!read) return 'no_key';
  if ('error' in read) {
    // cannot read it: keep the last known state, note why (admins see it on /admin/models)
    await createServiceClient().from('providers').update({ config: { ...config, balanceError: read.error, balanceErrorAt: new Date().toISOString() } as unknown as Json }).eq('id', 'fal');
    return `unknown: ${read.error}`;
  }
  if (config.balanceError) {
    const { balanceError: _e, balanceErrorAt: _a, ...rest } = config;
    void _e; void _a;
    await createServiceClient().from('providers').update({ config: rest as unknown as Json }).eq('id', 'fal');
  }
  const threshold = await falThreshold();
  const signal: BalanceState = read.amount <= 0 ? 'empty' : read.amount < threshold ? 'low' : 'ok';
  return (await noteBalance('fal', signal, { source: 'billing_api', amount: read.amount, currency: read.currency, threshold })) ?? 'error';
}

/**
 * Why a model has no usable route right now: 'maintenance' when its providers are paused by the owner or out of
 * credit (the customer gets the maintenance message), else 'busy' (a short outage or throttle).
 */
export async function noRouteReason(model: string): Promise<'maintenance' | 'busy'> {
  const sb = createServiceClient();
  const [{ data }, paused] = await Promise.all([
    sb.from('model_routes').select('provider_id, providers!inner(enabled, unavailable_until, last_error, config)').eq('model_slug', model).eq('enabled', true),
    blockedProviders(),
  ]);
  const now = Date.now();
  const routes = (data ?? []) as unknown as { provider_id: ProviderId; providers: { enabled: boolean; unavailable_until: string | null; last_error: string | null; config: { balance?: Balance } | null } }[];
  if (!routes.length) return 'busy';
  const blockedForGood = routes.every((r) => {
    const p = r.providers;
    if (paused.has(r.provider_id)) return true;
    const cooling = p.unavailable_until && Date.parse(p.unavailable_until) > now;
    return !!cooling && (/^no_balance/.test(p.last_error ?? '') || p.config?.balance?.state === 'empty');
  });
  return blockedForGood ? 'maintenance' : 'busy';
}

/**
 * Models under maintenance: every enabled route is on a provider the owner paused (none while no switch is on).
 * Pure part, tested: routes = [{ model, provider }] of enabled routes.
 */
export function modelsOnlyOn(routes: { model: string; provider: ProviderId }[], paused: Set<ProviderId>): Set<string> {
  const out = new Set<string>();
  if (!paused.size) return out;
  const byModel = new Map<string, ProviderId[]>();
  for (const r of routes) byModel.set(r.model, [...(byModel.get(r.model) ?? []), r.provider]);
  for (const [model, providers] of byModel) if (providers.every((p) => paused.has(p))) out.add(model);
  return out;
}

const gh = globalThis as unknown as { __vinomMaint?: { at: number; key: string; set: Set<string> }; __vinomBlocked?: { at: number; set: Set<ProviderId> } };
export async function maintenanceModels(): Promise<Set<string>> {
  const paused = await blockedProviders();
  if (!paused.size) return new Set();
  const key = [...paused].sort().join(',');
  const c = gh.__vinomMaint;
  if (c && c.key === key && Date.now() - c.at < 10_000) return c.set;
  const { data } = await createServiceClient().from('model_routes').select('model_slug, provider_id').eq('enabled', true);
  const set = modelsOnlyOn((data ?? []).map((r) => ({ model: r.model_slug, provider: r.provider_id as ProviderId })), paused);
  gh.__vinomMaint = { at: Date.now(), key, set };
  return set;
}
