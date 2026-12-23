import 'server-only';
import { z } from 'zod';
import { getDb, newId, nowIso } from './db';
import { capture, CreditError, release, reserve, serverQuote } from './credits';
import { providerFor } from './providers';
import { findClientPriceKey } from './http';
import { PricingError } from '@/config/pricing';
import { getPlan } from '@/config/plans';
import { getModel } from '@/lib/catalog/models';
import type { Asset, Generation, Notification, User } from '@/lib/types';

/** Body accepted by POST /api/generations. NOTE: no cost/credits field — price is computed here. */
/**
 * One input file. The studios send `{ kind, url }`; API callers may also send `{ kind, ref }` or just the string
 * `"asset:<id>"`. Real data reads the kind from the stored file, so a missing kind only matters in demo.
 */
const inputItem = z.preprocess(
  (v) => (typeof v === 'string' ? { url: v } : v && typeof v === 'object' && !('url' in v) && 'ref' in v ? { ...(v as object), url: (v as { ref: unknown }).ref } : v),
  z.object({
    kind: z.enum(['image', 'video', 'audio']).default('image'),
    url: z.string({ error: 'inputs: each input needs "url" (or "ref"), e.g. "asset:<id>"' }).min(1).max(2048),
    label: z.string().max(80).optional(),
  }),
);

export const createGenerationBody = z.object({
  tool: z.string().min(3).max(40),
  prompt: z.string().max(4000).default(''),
  negativePrompt: z.string().max(2000).optional(),
  params: z.record(z.string(), z.unknown()).default({}),
  inputs: z.array(inputItem).max(24).optional(),
  projectId: z.string().max(64).optional(),
});

export type CreateResult =
  | { ok: true; generation: Generation }
  | { ok: false; status: number; code: string; message: string; needed?: number; balance?: number };

export async function createGeneration(user: User, rawBody: unknown): Promise<CreateResult> {
  const priceKey = findClientPriceKey(rawBody);
  if (priceKey) return { ok: false, status: 400, code: 'client_cost_forbidden', message: `Field "${priceKey}" is not allowed: cost is computed by the server.` };
  const parsed = createGenerationBody.safeParse(rawBody);
  if (!parsed.success) {
    const i = parsed.error.issues[0];
    return { ok: false, status: 400, code: 'invalid_body', message: i ? `${i.path.length ? `${i.path.join('.')}: ` : ''}${i.message}` : 'Invalid body' };
  }
  const body = parsed.data;
  const db = getDb();

  // consent is mandatory for voice cloning (enforced on the server, not only in the UI)
  if (body.tool === 'audio.clone' && body.params.consent !== true) {
    return { ok: false, status: 400, code: 'consent_required', message: 'Voice cloning requires explicit consent.' };
  }

  // a generation can only be filed into a project the caller owns or can edit
  if (body.projectId) {
    const prj = db.projects.get(body.projectId);
    const member = prj && db.projectMembers.find((x) => x.projectId === prj.id && x.userId === user.id && x.status === 'active');
    if (!prj || (prj.userId !== user.id && !(member && (member.role === 'owner' || member.role === 'editor')))) {
      return { ok: false, status: 404, code: 'not_found', message: 'Project not found.' };
    }
  }

  // inputs may reference the user's own uploads as `asset:<id>` — resolve them, ownership-checked
  if (body.inputs) {
    for (const inp of body.inputs) {
      if (!inp.url.startsWith('asset:')) continue;
      const a = db.assets.get(inp.url.slice(6));
      if (!a || a.userId !== user.id || a.trashedAt) return { ok: false, status: 400, code: 'invalid_input', message: 'Input media not found.' };
      inp.url = a.url;
    }
  }

  // moderation (pre-submit): banned words
  const lower = `${body.prompt} ${body.negativePrompt ?? ''}`.toLowerCase();
  const hit = db.bannedWords.find((w) => w && lower.includes(w.toLowerCase()));
  if (hit) return { ok: false, status: 422, code: 'prompt_blocked', message: 'This prompt is not allowed by our usage policy.' };

  const model = String(body.params.model ?? '');
  const m = model ? getModel(model) : undefined;
  if (model && (!m || m.comingSoon || db.modelOverrides.get(model)?.enabled === false)) {
    return { ok: false, status: 400, code: 'model_unavailable', message: 'This model is not available.' };
  }

  // authoritative quote
  let q;
  try {
    q = serverQuote(user.id, body.tool, body.params);
  } catch (e) {
    if (e instanceof PricingError) return { ok: false, status: e.code === 'resolution_locked' || e.code === 'model_locked' ? 402 : 400, code: e.code, message: e.message };
    throw e;
  }

  // concurrency limit (plan)
  const plan = getPlan(db.subscriptions.get(user.id)?.planId ?? 'free');
  const active = [...db.generations.values()].filter((x) => x.userId === user.id && (x.status === 'queued' || x.status === 'running')).length;
  if (active >= plan.concurrency) {
    return { ok: false, status: 429, code: 'concurrency_limit', message: `Your plan allows ${plan.concurrency} generation(s) at a time.` };
  }

  const id = newId('gen');
  try {
    reserve(user.id, q.total, id, `Generation · ${m?.name ?? body.tool}`);
  } catch (e) {
    if (e instanceof CreditError) return { ok: false, status: 402, code: e.code, message: e.message, needed: e.needed, balance: e.balance };
    throw e;
  }

  const gen: Generation = {
    id,
    userId: user.id,
    tool: body.tool,
    model: model || body.tool,
    prompt: body.prompt,
    negativePrompt: body.negativePrompt,
    params: body.params,
    cost: q.total,
    status: 'queued',
    progress: 0,
    provider: 'mock',
    outputs: [],
    favorite: false,
    published: Boolean(db.preferences.get(user.id)?.defaults.autoPublish),
    projectId: body.projectId,
    inputs: body.inputs,
    createdAt: nowIso(),
  };
  db.generations.set(id, gen);

  try {
    const provider = providerFor(gen.model);
    gen.provider = provider.id;
    const { externalId } = await provider.submit({
      tool: gen.tool, model: gen.model, prompt: gen.prompt, negativePrompt: gen.negativePrompt, params: gen.params,
      inputs: gen.inputs, priority: plan.boostSpeed || gen.params.boost ? 'boost' : 'normal', generationId: id,
    });
    gen.externalId = externalId;
  } catch (e) {
    gen.status = 'failed';
    gen.error = 'Provider unavailable';
    gen.refunded = true;
    release(id, 'provider unavailable');
  }
  return { ok: true, generation: gen };
}

function notify(userId: string, n: Omit<Notification, 'id' | 'userId' | 'read' | 'createdAt'>) {
  const db = getDb();
  const prefs = db.preferences.get(userId);
  const byKind = prefs?.notifications as Record<string, { inApp: boolean } | undefined> | undefined;
  const pref = byKind?.[n.kind];
  if (pref && !pref.inApp) return; // moderation notices have no preference: always delivered
  db.notifications.unshift({ id: newId('ntf'), userId, read: false, createdAt: nowIso(), ...n });
}

/** Pull the latest provider status and settle credits on terminal states. Idempotent. */
export async function refreshGeneration(gen: Generation): Promise<Generation> {
  if (gen.status !== 'queued' && gen.status !== 'running') return gen;
  if (!gen.externalId) return gen;
  const db = getDb();
  const st = await providerFor(gen.model).status(gen.externalId);
  if (st.status === 'queued' || st.status === 'running') {
    if (st.status === 'running' && !gen.startedAt) gen.startedAt = nowIso();
    gen.status = st.status;
    gen.progress = st.progress;
    gen.etaSec = st.etaSec;
    return gen;
  }
  gen.finishedAt = nowIso();
  gen.etaSec = 0;
  if (st.status === 'succeeded') {
    gen.status = 'succeeded';
    gen.progress = 100;
    gen.outputs = st.outputs ?? [];
    capture(gen.id);
    for (const o of gen.outputs) {
      const a: Asset = {
        id: newId('ast'), userId: gen.userId, kind: o.kind, source: 'generation', generationId: gen.id,
        name: (gen.prompt || gen.tool).slice(0, 48), url: o.url, thumbUrl: o.thumbUrl, width: o.width, height: o.height,
        durationSec: o.durationSec, sizeBytes: o.kind === 'video' ? 2_000_000 : 400_000, favorite: false, createdAt: nowIso(),
      };
      db.assets.set(a.id, a);
    }
    notify(gen.userId, { kind: 'generation_done', title: 'generation_done', body: `${getModel(gen.model)?.name ?? gen.tool}`, href: `/app/history?focus=${gen.id}` });
    const w = db.wallets.get(gen.userId);
    const th = db.preferences.get(gen.userId)?.lowCreditThreshold ?? 50;
    if (w && w.balance < th) notify(gen.userId, { kind: 'low_credits', title: 'low_credits', body: String(w.balance), href: '/app/settings/credits' });
  } else {
    gen.status = st.status === 'canceled' ? 'canceled' : 'failed';
    gen.error = st.error;
    gen.refunded = true;
    release(gen.id, st.status === 'canceled' ? 'canceled' : 'generation failed');
    if (gen.status === 'failed') notify(gen.userId, { kind: 'generation_failed', title: 'generation_failed', body: String(gen.cost), href: `/app/history?focus=${gen.id}` });
  }
  return gen;
}

export async function refreshActiveFor(userId: string) {
  const db = getDb();
  const active = [...db.generations.values()].filter((x) => x.userId === userId && (x.status === 'queued' || x.status === 'running'));
  await Promise.all(active.map(refreshGeneration));
}

export async function cancelGeneration(gen: Generation) {
  if (gen.status !== 'queued' && gen.status !== 'running') return gen;
  if (gen.externalId) await providerFor(gen.model).cancel?.(gen.externalId);
  gen.status = 'canceled';
  gen.finishedAt = nowIso();
  gen.refunded = true;
  release(gen.id, 'canceled');
  return gen;
}

/** Strip server-only fields before sending to the browser. */
export function publicGeneration(g: Generation) {
  const { externalId: _e, ...rest } = g;
  return rest;
}
