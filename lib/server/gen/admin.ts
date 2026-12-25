import 'server-only';
import { createServiceClient } from '@/lib/supabase/admin';
import { CREDIT_USD } from '@/config/pricing';
import { defaultPriceTable, type ResPrices } from '@/config/price-table';
import { getModel } from '@/lib/catalog/models';
import type { Generation, User } from '@/lib/types';
import type { Database, Json } from '@/lib/supabase/types';
import { invalidateCatalog } from './catalog';
import { audioPaused, getElevenQuota } from './quota';
import { pausedProviders } from './provider-health';
import { cancelGeneration, startGeneration, toGenerations } from './engine';

/**
 * Admin views on real data: "Models & pricing" (models + pricing_rules + routes + provider health + spend)
 * and "Generations" (every user's jobs, refund, retry, cancel). Service role on the server only; every
 * change is written to admin_audit_log and the live catalog cache is dropped so prices apply at once.
 */
type GenRow = Database['public']['Tables']['generations']['Row'];
type Actor = Pick<User, 'id'> & { impersonator?: string };

const today = () => new Date().toISOString().slice(0, 10);

export async function auditReal(actor: Actor, action: string, targetType: string, targetId: string, details: Record<string, unknown>, reason?: string) {
  const { error } = await createServiceClient().from('admin_audit_log').insert({
    actor_id: actor.impersonator ?? actor.id, action, target_type: targetType, target_id: targetId, details: details as NonNullable<Json>, reason: reason ?? null,
  });
  if (error) console.error('[admin] audit write failed', error.message);
}

// ---------------------------------------------------------------- models & pricing
export async function adminModels() {
  const sb = createServiceClient();
  const [models, rules, routes, providers, spend, cap, alertPct, quota, quotaPct, paused] = await Promise.all([
    sb.from('models').select('*').order('sort'),
    sb.from('pricing_rules').select('*').eq('tool', 'model'),
    sb.from('model_routes').select('model_slug, provider_id, provider_model, priority, enabled').order('priority'),
    sb.from('providers').select('id, name, enabled, unavailable_until, last_error, last_error_at, config'),
    sb.from('spend_daily').select('provider, usd, calls').eq('day', today()),
    sb.rpc('setting_numeric', { p_key: 'spend.daily_cap_usd' }),
    sb.rpc('setting_numeric', { p_key: 'spend.alert_pct' }),
    getElevenQuota(60_000), // free ElevenLabs call, at most once a minute
    sb.rpc('setting_numeric', { p_key: 'elevenlabs.alert_pct' }),
    pausedProviders().catch(() => new Set<string>()),
  ]);
  for (const r of [models, rules, routes, providers, spend]) if (r.error) throw r.error;
  const ruleBy = new Map((rules.data ?? []).map((r) => [r.model_slug, r]));
  const items = (models.data ?? []).map((m) => {
    const r = ruleBy.get(m.slug);
    const def = defaultPriceTable.modelBase[m.slug];
    const perUnit = r?.credits_per_unit ?? def?.perUnit ?? 0;
    const providerUsdPerUnit = Number(r?.provider_usd_per_unit ?? def?.providerUsdPerUnit ?? 0);
    const res = ((r?.multipliers as { res?: ResPrices } | null)?.res) ?? def?.res;
    const rev = perUnit * CREDIT_USD;
    const overridden = !!def && (perUnit !== def.perUnit || Math.abs(providerUsdPerUnit - def.providerUsdPerUnit) > 1e-9 || JSON.stringify(res ?? null) !== JSON.stringify(def.res ?? null));
    return {
      slug: m.slug,
      name: m.name,
      kind: m.kind,
      provider: m.provider_id,
      unit: r?.unit ?? def?.unit ?? 'image',
      perUnit,
      providerUsdPerUnit,
      defaultPerUnit: def?.perUnit ?? perUnit,
      margin: rev > 0 ? (rev - providerUsdPerUnit) / rev : 0,
      enabled: m.enabled,
      comingSoon: m.coming_soon,
      tags: m.tags ?? [],
      order: m.sort,
      overridden,
      res: res ?? null,
      routes: (routes.data ?? []).filter((x) => x.model_slug === m.slug).map((x) => ({ provider: x.provider_id, model: x.provider_model, priority: x.priority, enabled: x.enabled })),
    };
  });
  const now = Date.now();
  const spentByProvider = Object.fromEntries((spend.data ?? []).map((s) => [s.provider, { usd: Number(s.usd), calls: s.calls }]));
  const spentUsd = (spend.data ?? []).reduce((a, s) => a + Number(s.usd), 0);
  return {
    items,
    creditUsd: CREDIT_USD,
    real: true,
    providers: (providers.data ?? []).map((p) => ({
      id: p.id, name: p.name, enabled: p.enabled,
      coolingDown: !!p.unavailable_until && Date.parse(p.unavailable_until) > now,
      unavailableUntil: p.unavailable_until, lastError: p.last_error, lastErrorAt: p.last_error_at,
      spentUsd: spentByProvider[p.id]?.usd ?? 0, calls: spentByProvider[p.id]?.calls ?? 0,
      paused: (paused as Set<string>).has(p.id),
      balance: ((p.config as { balance?: unknown } | null)?.balance ?? null) as never,
      balanceError: ((p.config as { balanceError?: string } | null)?.balanceError ?? null),
    })),
    spend: { day: today(), usd: +spentUsd.toFixed(4), capUsd: Number(cap.data ?? 5), alertPct: Number(alertPct.data ?? 80) },
    quota: {
      elevenlabs: quota
        ? { used: quota.used, limit: quota.limit, remaining: quota.remaining, pct: quota.pct, resetAt: quota.resetAt, tier: quota.tier, checkedAt: quota.checkedAt, error: quota.error ?? null, paused: audioPaused(quota), alertPct: Number(quotaPct.data ?? 80) }
        : null,
    },
  };
}

export interface ModelPatch {
  enabled?: boolean;
  perUnit?: number;
  providerUsdPerUnit?: number;
  tags?: string[];
  order?: number;
  res?: ResPrices;
}

export async function patchModel(actor: Actor, slug: string, patch: ModelPatch, reset = false) {
  const sb = createServiceClient();
  const { data: m, error } = await sb.from('models').select('*').eq('slug', slug).maybeSingle();
  if (error) throw error;
  if (!m) return null;
  const { data: rule } = await sb.from('pricing_rules').select('*').eq('tool', 'model').eq('model_slug', slug).maybeSingle();
  const def = defaultPriceTable.modelBase[slug];
  const changes: Record<string, { from: unknown; to: unknown }> = {};

  if (reset) {
    if (!def) return null;
    patch = { perUnit: def.perUnit, providerUsdPerUnit: def.providerUsdPerUnit, ...(def.res ? { res: def.res } : {}) };
  }

  const modelUpd: Database['public']['Tables']['models']['Update'] = {};
  if (patch.enabled !== undefined && patch.enabled !== m.enabled) { modelUpd.enabled = patch.enabled; changes.enabled = { from: m.enabled, to: patch.enabled }; }
  if (patch.tags !== undefined && JSON.stringify(patch.tags) !== JSON.stringify(m.tags)) { modelUpd.tags = patch.tags; changes.tags = { from: m.tags, to: patch.tags }; }
  if (patch.order !== undefined && patch.order !== m.sort) { modelUpd.sort = patch.order; changes.order = { from: m.sort, to: patch.order }; }
  if (Object.keys(modelUpd).length) {
    const { error: e } = await sb.from('models').update(modelUpd).eq('slug', slug);
    if (e) throw e;
  }

  const prevRes = ((rule?.multipliers as { res?: ResPrices } | null)?.res) ?? def?.res;
  const curPer = rule?.credits_per_unit ?? def?.perUnit ?? 0;
  const curUsd = Number(rule?.provider_usd_per_unit ?? def?.providerUsdPerUnit ?? 0);
  let nextRes = patch.res ?? prevRes;
  // a per-model price edit on a resolution-priced model moves the default resolution row with it
  if (!patch.res && prevRes && (patch.perUnit !== undefined || patch.providerUsdPerUnit !== undefined)) {
    const key = Object.entries(prevRes).find(([, v]) => v.perUnit === curPer)?.[0];
    if (key) nextRes = { ...prevRes, [key]: { perUnit: patch.perUnit ?? curPer, providerUsdPerUnit: patch.providerUsdPerUnit ?? curUsd } };
  }
  const priceChanged = (patch.perUnit !== undefined && patch.perUnit !== curPer)
    || (patch.providerUsdPerUnit !== undefined && Math.abs(patch.providerUsdPerUnit - curUsd) > 1e-9)
    || JSON.stringify(nextRes ?? null) !== JSON.stringify(prevRes ?? null);
  if (priceChanged) {
    const perUnit = patch.perUnit ?? curPer;
    const usd = patch.providerUsdPerUnit ?? curUsd;
    const multipliers = { ...((rule?.multipliers as Record<string, unknown> | null) ?? {}), ...(nextRes ? { res: nextRes } : {}) } as NonNullable<Json>;
    if (rule) {
      const { error: e } = await sb.from('pricing_rules').update({ credits_per_unit: perUnit, provider_usd_per_unit: usd, multipliers, updated_at: new Date().toISOString() }).eq('id', rule.id);
      if (e) throw e;
    } else {
      const { error: e } = await sb.from('pricing_rules').insert({ tool: 'model', model_slug: slug, unit: def?.unit ?? 'image', credits_per_unit: perUnit, provider_usd_per_unit: usd, multipliers, active: true });
      if (e) throw e;
    }
    if (perUnit !== curPer) changes.perUnit = { from: curPer, to: perUnit };
    if (Math.abs(usd - curUsd) > 1e-9) changes.providerUsdPerUnit = { from: curUsd, to: usd };
    if (JSON.stringify(nextRes ?? null) !== JSON.stringify(prevRes ?? null)) changes.res = { from: prevRes ?? null, to: nextRes ?? null };
  }

  if (Object.keys(changes).length) {
    invalidateCatalog();
    await auditReal(actor, reset ? 'model.reset' : 'model.update', 'model', slug, changes);
  }
  const all = await adminModels();
  return all.items.find((x) => x.slug === slug) ?? null;
}

/** Clears a provider's cooldown (after a top-up or a fixed key). */
export async function clearProviderCooldown(actor: Actor, id: string) {
  const sb = createServiceClient();
  const { data: cur } = await sb.from('providers').select('config').eq('id', id).maybeSingle();
  // "Resume now" after a top-up also forgets the "out of credit" state, so automatic maintenance ends at once
  const config = { ...((cur?.config as Record<string, unknown> | null) ?? {}) };
  const bal = config.balance as { state?: string } | undefined;
  if (bal?.state === 'empty') config.balance = { ...bal, state: 'unknown', since: new Date().toISOString() };
  const { data, error } = await sb.from('providers').update({ unavailable_until: null, config: config as never }).eq('id', id).select('id').maybeSingle();
  if (error) throw error;
  if (!data) return false;
  (await import('./provider-health')).forgetBlockedProviders();
  await auditReal(actor, 'provider.cooldown_clear', 'provider', id, {});
  return true;
}

// ---------------------------------------------------------------- generations
const kindOf = (r: Pick<GenRow, 'tool' | 'model_slug'>): 'image' | 'video' | 'audio' => {
  const k = r.model_slug ? getModel(r.model_slug)?.kind : undefined;
  if (k === 'image' || k === 'video' || k === 'audio') return k;
  const head = r.tool.split('.')[0];
  return head === 'video' || head === 'motion' || head === 'film' ? 'video' : head === 'audio' ? 'audio' : 'image';
};

async function authors(ids: string[]) {
  if (!ids.length) return new Map<string, { displayName: string; username: string; avatarSeed: string }>();
  const { data } = await createServiceClient().from('profiles').select('user_id, display_name, username').in('user_id', [...new Set(ids)]);
  return new Map((data ?? []).map((p) => [p.user_id, { displayName: p.display_name || p.username, username: p.username, avatarSeed: p.user_id }]));
}

export async function toAdmin(rows: GenRow[]) {
  const [gens, who] = await Promise.all([toGenerations(rows), authors(rows.map((r) => r.user_id))]);
  return gens.map((g: Generation, i) => {
    const r = rows[i];
    return {
      ...g,
      refunded: r.refunded,
      kind: kindOf(r),
      providerUsd: +Number(r.provider_usd || r.spend_usd || 0).toFixed(4),
      providerModel: r.provider_model,
      author: who.get(r.user_id) ?? { displayName: r.user_id.slice(0, 8), username: r.user_id.slice(0, 8), avatarSeed: r.user_id },
    };
  });
}

const ESCAPE = /[%_,()]/g;

export async function adminListGenerations(sp: URLSearchParams) {
  const sb = createServiceClient();
  const page = Math.max(1, Number(sp.get('page')) || 1);
  const pageSize = Math.min(100, Math.max(5, Number(sp.get('pageSize')) || 20));
  let q = sb.from('generations').select('*', { count: 'exact' }).is('deleted_at', null);
  const status = sp.get('status');
  if (status === 'queued' || status === 'running' || status === 'succeeded' || status === 'failed' || status === 'canceled') q = q.eq('status', status);
  const model = sp.get('model');
  if (model) q = q.eq('model_slug', model);
  const kind = sp.get('kind');
  if (kind === 'video') q = q.or('tool.like.video.%,tool.like.motion.%,tool.like.film.%');
  else if (kind === 'audio') q = q.like('tool', 'audio.%');
  else if (kind === 'image') q = q.or('tool.like.image.%,tool.like.edit.%,tool.like.apps.%');
  const from = sp.get('from');
  if (from && /^\d{4}-\d{2}-\d{2}$/.test(from)) q = q.gte('created_at', `${from}T00:00:00Z`);
  const to = sp.get('to');
  if (to && /^\d{4}-\d{2}-\d{2}$/.test(to)) q = q.lte('created_at', `${to}T23:59:59.999Z`);
  const text = (sp.get('q') ?? '').trim().slice(0, 100);
  if (text) {
    q = /^[0-9a-f-]{36}$/i.test(text) ? q.eq('id', text) : q.ilike('prompt', `%${text.replace(ESCAPE, ' ')}%`);
  }
  const userQ = (sp.get('user') ?? '').trim().toLowerCase().slice(0, 100);
  if (userQ) {
    if (/^[0-9a-f-]{36}$/i.test(userQ)) q = q.eq('user_id', userQ);
    else {
      const safe = userQ.replace(ESCAPE, ' ');
      const { data: ps } = await sb.from('profiles').select('user_id').or(`username.ilike.%${safe}%,display_name.ilike.%${safe}%`).limit(50);
      const ids = (ps ?? []).map((p) => p.user_id);
      if (!ids.length) return { items: [], total: 0, page, pageSize, models: await modelSlugs() };
      q = q.in('user_id', ids);
    }
  }
  const { data, count, error } = await q.order('created_at', { ascending: false }).range((page - 1) * pageSize, page * pageSize - 1);
  if (error) throw error;
  return { items: await toAdmin((data ?? []) as GenRow[]), total: count ?? 0, page, pageSize, models: await modelSlugs() };
}

async function modelSlugs() {
  const { data } = await createServiceClient().from('models').select('slug').order('sort');
  return (data ?? []).map((m) => m.slug);
}

async function rowById(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data } = await createServiceClient().from('generations').select('*').eq('id', id).maybeSingle();
  return (data as GenRow | null) ?? null;
}

export async function adminGetGeneration(id: string) {
  const row = await rowById(id);
  if (!row) return null;
  const { data: ledger } = await createServiceClient().from('credit_ledger').select('*').or(`ref.eq.${id},ref.eq.refund:${id}`).order('created_at');
  const [generation] = await toAdmin([row]);
  return {
    generation,
    ledger: (ledger ?? []).map((l) => ({ id: l.id, userId: l.user_id, kind: l.kind, amount: l.amount, balanceAfter: l.balance_after, status: l.status, description: l.description, ref: l.ref ?? undefined, createdAt: l.created_at })),
  };
}

export type AdminGenResult = { ok: true; generation: unknown } | { ok: false; status: number; code: string; message: string };

/** Manual refund of a succeeded job: marks it once (atomic), then credits the owner. Failed/canceled jobs refund themselves. */
export async function adminRefundGeneration(actor: Actor, id: string, reason: string): Promise<AdminGenResult> {
  const sb = createServiceClient();
  const row = await rowById(id);
  if (!row) return { ok: false, status: 404, code: 'not_found', message: 'Not found' };
  if (row.status !== 'succeeded') return { ok: false, status: 409, code: 'not_refundable', message: 'Failed and canceled generations are refunded automatically' };
  const { data: marked } = await sb.from('generations').update({ refunded: true }).eq('id', id).eq('refunded', false).eq('status', 'succeeded').select('id').maybeSingle();
  if (!marked) return { ok: false, status: 409, code: 'already_refunded', message: 'This generation was already refunded' };
  if (row.cost > 0) {
    const { error } = await sb.rpc('grant_credits', { p_user: row.user_id, p_amount: row.cost, p_kind: 'admin_adjust', p_description: `Refunded · ${reason}`, p_ref: `refund:${id}`, p_actor: actor.impersonator ?? actor.id });
    if (error) {
      await sb.from('generations').update({ refunded: false }).eq('id', id);
      return { ok: false, status: 500, code: 'refund_failed', message: error.message };
    }
  }
  await auditReal(actor, 'generation.refund', 'generation', id, { credits: row.cost, user: row.user_id }, reason);
  return { ok: true, generation: (await adminGetGeneration(id))?.generation };
}

/** Re-submits a failed/canceled job for its owner: same server pricing, hold and refund rules as a normal request. */
export async function adminRetryGeneration(actor: Actor, id: string, reason?: string): Promise<AdminGenResult> {
  const row = await rowById(id);
  if (!row) return { ok: false, status: 404, code: 'not_found', message: 'Not found' };
  if (row.status !== 'failed' && row.status !== 'canceled') return { ok: false, status: 409, code: 'not_retryable', message: 'Only failed or canceled generations can be retried' };
  const { data: owner } = await createServiceClient().from('profiles').select('user_id, status').eq('user_id', row.user_id).maybeSingle();
  if (!owner || owner.status !== 'active') return { ok: false, status: 409, code: 'user_inactive', message: 'The owner account is not active' };
  const params = { ...((row.params as Record<string, unknown>) ?? {}) };
  delete params.chars; // server-owned: recomputed from the text
  if (row.model_slug && params.model === undefined) params.model = row.model_slug;
  const inputs = ((row.inputs as { kind: 'image' | 'video' | 'audio'; ref?: string; label?: string }[] | null) ?? []).filter((i) => i.ref).map((i) => ({ kind: i.kind, url: i.ref!, ...(i.label ? { label: i.label } : {}) }));
  const res = await startGeneration({ id: row.user_id } as User, {
    tool: row.tool, prompt: row.prompt, negativePrompt: row.negative_prompt ?? undefined, params, inputs, projectId: row.project_id ?? undefined,
  });
  if (!res.ok) return { ok: false, status: res.status, code: res.code, message: res.message };
  await auditReal(actor, 'generation.retry', 'generation', id, { newId: res.generation.id, credits: res.generation.cost }, reason);
  const [generation] = await toAdmin([(await rowById(res.generation.id))!]);
  return { ok: true, generation };
}

/** Stops a running job on behalf of its owner (refund is automatic). */
export async function adminCancelGeneration(actor: Actor, id: string, reason?: string): Promise<AdminGenResult> {
  const row = await rowById(id);
  if (!row) return { ok: false, status: 404, code: 'not_found', message: 'Not found' };
  if (row.status !== 'queued' && row.status !== 'running') return { ok: false, status: 409, code: 'not_running', message: 'Only queued or running generations can be canceled' };
  const fresh = await cancelGeneration(row.user_id, id);
  if (!fresh) return { ok: false, status: 409, code: 'not_running', message: 'Already finished' };
  await auditReal(actor, 'generation.cancel', 'generation', id, { user: row.user_id }, reason);
  const [generation] = await toAdmin([fresh]);
  return { ok: true, generation };
}

// ---------------------------------------------------------------- provider daily spend cap
/** Admin sets the daily provider spend cap (USD, all providers together). Reason required; every change is audited. */
export async function setSpendCap(admin: Actor, capUsd: number, reason: string) {
  const sb = createServiceClient();
  const { data: before } = await sb.rpc('setting_numeric', { p_key: 'spend.daily_cap_usd' });
  const { error } = await sb.from('app_settings').upsert({ key: 'spend.daily_cap_usd', value: capUsd as unknown as NonNullable<Json> });
  if (error) throw error;
  await auditReal(admin, 'settings.spend_cap', 'setting', 'spend.daily_cap_usd', { from: before === null ? null : Number(before), to: capUsd }, reason);
  return { from: before === null ? null : Number(before), to: capUsd };
}
