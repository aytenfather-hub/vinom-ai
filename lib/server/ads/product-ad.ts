import 'server-only';
import { after } from 'next/server';
import { z } from 'zod';
import { createServiceClient } from '@/lib/supabase/admin';
import { quote, PricingError } from '@/config/pricing';
import { getPlan } from '@/config/plans';
import type { Json } from '@/lib/supabase/types';
import type { User } from '@/lib/types';
import { liveCatalog } from '@/lib/server/gen/catalog';
import { AD_PART_SEEDANCE_SEC, refreshActiveFor, startGeneration } from '@/lib/server/gen/engine';
import { AdPlanError, blockedMessage, moderatePrompt, planProductAd } from '@/lib/server/gen/agents';
import { liveOrAdmin } from '@/lib/server/gen/characters-gate';
import { GEN_BUCKET, signPaths, UPLOAD_BUCKET } from '@/lib/server/gen/storage';
import { flagOn } from '@/lib/server/admin-users';
import { rateLimit } from '@/lib/server/rate-limit';
import { toUser } from '@/lib/server/auth/real';
import { composeAndStore } from './compose-store';
import type { AdMusic, AdShot } from './types';

/**
 * Product Ad («إعلان منتج»). Every paid step is an ordinary generation through startGeneration (server price,
 * atomic hold, automatic refund on failure), started one by one as the user's plan allows:
 *   shot: first frame (Nano Banana 3 + product photos) → image-to-video (tier model) ; plus one music track.
 * The quote shown before «شغّل» is the sum of those same server prices. Nothing starts without it being confirmed.
 */
export const AD_FLAG = 'apps.product_ad';
export const MAX_ACTIVE_ADS = 2;
export const MAX_PRODUCTS = 5;
export const SHOTS = 7;

export const AD_TIERS = {
  standard: { frameRes: '1K', videoModel: 'seedance-1-lite', videoRes: '720p', duration: AD_PART_SEEDANCE_SEC },
  pro: { frameRes: '2K', videoModel: 'kling-2-5-turbo', videoRes: '1080p', duration: 5 },
} as const;
export type AdTier = keyof typeof AD_TIERS;
const FRAME_MODEL = 'nano-banana-3';
const MUSIC = { model: 'eleven-music', duration: 30 };

/** Default trim of each generated clip (fast cuts ≈ 2.6–3.5 s), the finale a little longer. */
export function defaultTrim(tier: AdTier, last: boolean): { from: number; to: number } {
  if (tier === 'standard') return last ? { from: 0, to: 3 } : { from: 0.2, to: 2.9 };
  return last ? { from: 0.5, to: 4 } : { from: 0.6, to: 3.3 };
}

type Row = {
  id: string; user_id: string; title: string; brief: string; locale: string; tier: string; aspect: string; status: string;
  product_asset_ids: string[]; shots: Json; music: Json; endcard_asset_id: string | null; quote: number; watermark: boolean;
  outputs: Json; error: string | null; compose_started_at: string | null; advancing_until?: string | null; created_at: string; updated_at: string;
};
type Fail = { ok: false; status: number; code: string; message: string; needed?: number; balance?: number; quote?: number };
const fail = (status: number, code: string, message: string, extra: Partial<Fail> = {}): Fail => ({ ok: false, status, code, message, ...extra });

const shotsOf = (r: Row) => (Array.isArray(r.shots) ? (r.shots as unknown as AdShot[]) : []);
const musicOf = (r: Row) => ((r.music && typeof r.music === 'object' && !Array.isArray(r.music) ? r.music : {}) as unknown as AdMusic);
const live = (r: Row) => shotsOf(r).filter((s) => !s.removed);
const now = () => new Date().toISOString();

async function planOf(userId: string) {
  const { data: sub } = await createServiceClient().from('subscriptions').select('plan_id').eq('user_id', userId).maybeSingle();
  return getPlan((sub?.plan_id ?? 'free') as Parameters<typeof getPlan>[0]);
}

/** Server price of the whole ad for this user's plan: frames + clips of the shots kept + one music track. */
export async function adQuote(userId: string, tier: AdTier, aspect: string, shots: number): Promise<{ total: number; usd: number } | Fail> {
  const plan = await planOf(userId);
  const { table } = await liveCatalog();
  const t = AD_TIERS[tier];
  const ctx = { planId: plan.id, planMaxResolution: plan.maxResolution, planBoostIncluded: plan.boostSpeed };
  try {
    const frame = quote('image.create', { model: FRAME_MODEL, resolution: t.frameRes, aspectRatio: aspect, numImages: 1 }, ctx, table);
    const clip = quote('video.create', { model: t.videoModel, duration: t.duration, resolution: t.videoRes, aspectRatio: aspect }, ctx, table);
    const music = quote('audio.music', { model: MUSIC.model, duration: MUSIC.duration }, ctx, table);
    return { total: shots * (frame.total + clip.total) + music.total, usd: +(shots * (frame.providerUsd + clip.providerUsd) + music.providerUsd).toFixed(4) };
  } catch (e) {
    if (e instanceof PricingError) return fail(e.code === 'resolution_locked' ? 402 : 400, e.code, e.code === 'resolution_locked' ? 'The pro ad (1080p) needs a paid plan.' : e.message);
    throw e;
  }
}

// ---------------------------------------------------------------- API shape
export interface AdView {
  id: string; title: string; brief: string; status: string; tier: AdTier; aspect: string; quote: number; watermark: boolean; error: string | null;
  products: { assetId: string; url: string }[];
  shots: (Pick<AdShot, 'n' | 'title' | 'framePrompt' | 'motionPrompt' | 'status' | 'error' | 'removed' | 'from' | 'to'> & { frameUrl?: string; videoUrl?: string; genStatus?: string })[];
  music: { status: string };
  outputs: { aspect: string; assetId: string; url: string }[];
  createdAt: string;
}

async function toView(r: Row): Promise<AdView> {
  const sb = createServiceClient();
  const shots = shotsOf(r);
  const genIds = shots.flatMap((s) => [s.frameGenId, s.videoGenId]).filter((x): x is string => !!x);
  const { data: gens } = genIds.length ? await sb.from('generations').select('id, status, outputs').in('id', genIds).eq('user_id', r.user_id) : { data: [] };
  const genPath = new Map((gens ?? []).map((g) => [g.id, (Array.isArray(g.outputs) ? (g.outputs as { path?: string }[])[0]?.path : undefined) ?? '']));
  const genStatus = new Map((gens ?? []).map((g) => [g.id, g.status as string]));
  const signedGen = await signPaths(GEN_BUCKET, [...genPath.values()]);
  const outIds = Object.entries((r.outputs ?? {}) as Record<string, string>);
  const assetIds = [...r.product_asset_ids, ...outIds.map(([, id]) => id)];
  const { data: assets } = assetIds.length ? await sb.from('assets').select('id, source, storage_path').in('id', assetIds).eq('user_id', r.user_id) : { data: [] };
  const up = await signPaths(UPLOAD_BUCKET, (assets ?? []).filter((a) => a.source === 'upload').map((a) => a.storage_path));
  const gen = await signPaths(GEN_BUCKET, (assets ?? []).filter((a) => a.source !== 'upload').map((a) => a.storage_path));
  const assetUrl = (id: string) => {
    const a = (assets ?? []).find((x) => x.id === id);
    return a ? ((a.source === 'upload' ? up : gen).get(a.storage_path) ?? '') : '';
  };
  return {
    id: r.id, title: r.title, brief: r.brief, status: r.status, tier: r.tier as AdTier, aspect: r.aspect, quote: r.quote, watermark: r.watermark, error: r.error,
    products: r.product_asset_ids.map((id) => ({ assetId: id, url: assetUrl(id) })),
    shots: shots.map((s) => ({
      n: s.n, title: s.title, framePrompt: s.framePrompt, motionPrompt: s.motionPrompt, status: s.status, error: s.error, removed: s.removed, from: s.from, to: s.to,
      frameUrl: s.frameGenId ? signedGen.get(genPath.get(s.frameGenId) ?? '') : undefined,
      videoUrl: s.videoGenId ? signedGen.get(genPath.get(s.videoGenId) ?? '') : undefined,
      genStatus: (s.videoGenId && genStatus.get(s.videoGenId)) || (s.frameGenId && genStatus.get(s.frameGenId)) || undefined,
    })),
    music: { status: musicOf(r).status ?? 'pending' },
    outputs: outIds.map(([aspect, id]) => ({ aspect, assetId: id, url: assetUrl(id) })),
    createdAt: r.created_at,
  };
}

async function ownRow(userId: string, id: string): Promise<Row | null> {
  if (!z.string().uuid().safeParse(id).success) return null;
  const { data } = await createServiceClient().from('product_ads').select('*').eq('id', id).eq('user_id', userId).maybeSingle();
  return (data as Row | null) ?? null;
}

export const adOn = (user: User) => liveOrAdmin(AD_FLAG, user);

// ---------------------------------------------------------------- plan
export const PlanBody = z.object({
  assetIds: z.array(z.string().uuid()).min(1).max(MAX_PRODUCTS),
  brief: z.string().max(800).default(''),
  aspect: z.enum(['9:16', '1:1', '16:9']).default('9:16'),
  tier: z.enum(['standard', 'pro']).default('standard'),
  locale: z.enum(['ar', 'en']).default('ar'),
});

async function photoJpegs(userId: string, ids: string[]): Promise<Uint8Array[] | null> {
  const sb = createServiceClient();
  const { data } = await sb.from('assets').select('id, user_id, kind, source, storage_path, trashed_at').in('id', ids);
  const rows = ids.map((id) => (data ?? []).find((a) => a.id === id));
  if (rows.some((a) => !a || a.user_id !== userId || a.kind !== 'image' || a.trashed_at)) return null;
  const sharp = (await import('sharp')).default;
  const out: Uint8Array[] = [];
  for (const a of rows) {
    const { data: blob } = await sb.storage.from(a!.source === 'upload' ? UPLOAD_BUCKET : GEN_BUCKET).download(a!.storage_path);
    if (!blob) return null;
    out.push(new Uint8Array(await sharp(Buffer.from(await blob.arrayBuffer())).rotate().resize(768, 768, { fit: 'inside', withoutEnlargement: true }).flatten({ background: '#ffffff' }).jpeg({ quality: 85 }).toBuffer()));
  }
  return out;
}

/** End card: the brand-kit logo centred on black (no text, so no font or language problems). */
async function makeEndCard(userId: string, aspect: string): Promise<string | null> {
  const sb = createServiceClient();
  const { data: kit } = await sb.from('brand_kits').select('logo_asset_id').eq('user_id', userId).maybeSingle();
  if (!kit?.logo_asset_id) return null;
  const { data: logo } = await sb.from('assets').select('id, user_id, kind, source, storage_path, trashed_at').eq('id', kit.logo_asset_id).maybeSingle();
  if (!logo || logo.user_id !== userId || logo.kind !== 'image' || logo.trashed_at) return null;
  const { data: blob } = await sb.storage.from(logo.source === 'upload' ? UPLOAD_BUCKET : GEN_BUCKET).download(logo.storage_path);
  if (!blob) return null;
  const sharp = (await import('sharp')).default;
  const W = aspect === '16:9' ? 1920 : 1080;
  const H = aspect === '9:16' ? 1920 : 1080;
  const mark = await sharp(Buffer.from(await blob.arrayBuffer())).resize(Math.round(W * 0.5), Math.round(H * 0.3), { fit: 'inside' }).png().toBuffer();
  const glow = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs><radialGradient id="g" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#ff5a1f" stop-opacity="0.22"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient></defs><rect width="100%" height="100%" fill="#07070a"/><rect width="100%" height="100%" fill="url(#g)"/></svg>`);
  const png = await sharp(glow).composite([{ input: mark, gravity: 'center' }]).png().toBuffer();
  const path = `${userId}/ads/endcards/${crypto.randomUUID()}.png`;
  const up = await sb.storage.from(GEN_BUCKET).upload(path, png, { contentType: 'image/png', upsert: false });
  if (up.error) return null;
  const { data: row } = await sb.from('assets').insert({ user_id: userId, kind: 'image', source: 'generation', name: 'End card', storage_path: path, mime_type: 'image/png', width: W, height: H, size_bytes: png.byteLength }).select('id').single();
  return row?.id ?? null;
}

export async function createAdPlan(user: User, raw: unknown): Promise<{ ok: true; ad: AdView } | Fail> {
  const p = PlanBody.safeParse(raw);
  if (!p.success) return fail(400, 'invalid_body', p.error.issues[0]?.message ?? 'Invalid body');
  const b = p.data;
  if (!(await rateLimit('ad:plan', user.id))) return fail(429, 'rate_limited', 'Too many plans. Wait a little.');
  if (b.brief.trim()) {
    const mod = await moderatePrompt(user.id, b.brief);
    if (!mod.allowed) return fail(422, 'prompt_blocked', blockedMessage(mod));
  }
  const ids = [...new Set(b.assetIds)];
  const photos = await photoJpegs(user.id, ids);
  if (!photos) return fail(400, 'invalid_input', 'Choose your own product photos.');
  const q = await adQuote(user.id, b.tier, b.aspect, SHOTS);
  if ('ok' in q) return q;
  const { data: kit } = await createServiceClient().from('brand_kits').select('name').eq('user_id', user.id).maybeSingle();
  let plan;
  try {
    plan = await planProductAd(user.id, { photos, brief: b.brief, lang: b.locale, brand: kit?.name });
  } catch (e) {
    const code = e instanceof AdPlanError ? e.code : 'unavailable';
    return fail(code === 'spend_cap' ? 503 : 502, code === 'spend_cap' ? 'capacity_reached' : 'director_unavailable', 'The director is busy. Try again in a minute.');
  }
  if (plan.verdict !== 'ok') return fail(422, plan.verdict === 'famous_brand' ? 'brand_not_allowed' : plan.verdict === 'not_a_product' ? 'not_a_product' : 'prompt_blocked', plan.note.slice(0, 200) || 'This product cannot be used.');
  if (plan.shots.length < SHOTS) return fail(502, 'director_unavailable', 'The director is busy. Try again in a minute.');
  const shots: AdShot[] = plan.shots.slice(0, SHOTS).map((s, i) => {
    const products = [...new Set(s.products.filter((n) => n >= 1 && n <= ids.length))];
    return {
      n: i + 1, title: s.title.slice(0, 60), framePrompt: s.framePrompt.slice(0, 1500), motionPrompt: s.motionPrompt.slice(0, 600),
      products: products.length ? products : [1], ...defaultTrim(b.tier, i === SHOTS - 1), status: 'pending',
    };
  });
  const plan0 = await planOf(user.id);
  const watermark = plan0.watermark && (await flagOn('gen.watermark', user));
  const endcard = await makeEndCard(user.id, b.aspect).catch(() => null);
  const { data, error } = await createServiceClient().from('product_ads').insert({
    user_id: user.id, title: (plan.title || plan.productName || 'Product ad').slice(0, 120), brief: b.brief, locale: b.locale, tier: b.tier, aspect: b.aspect,
    product_asset_ids: ids, shots: shots as unknown as Json, music: { prompt: plan.musicPrompt.slice(0, 600) } as Json, endcard_asset_id: endcard,
    quote: q.total, watermark, status: 'draft',
  }).select('*').single();
  if (error || !data) throw error ?? new Error('insert failed');
  return { ok: true, ad: await toView(data as Row) };
}

// ---------------------------------------------------------------- edit the plan (draft only)
export const PatchBody = z.object({
  tier: z.enum(['standard', 'pro']).optional(),
  aspect: z.enum(['9:16', '1:1', '16:9']).optional(),
  title: z.string().min(1).max(120).optional(),
  shots: z.array(z.object({
    n: z.number().int().min(1).max(SHOTS),
    title: z.string().min(1).max(60).optional(),
    framePrompt: z.string().min(10).max(1500).optional(),
    motionPrompt: z.string().min(5).max(600).optional(),
    removed: z.boolean().optional(),
  })).max(SHOTS).optional(),
});

export async function patchAd(user: User, id: string, raw: unknown): Promise<{ ok: true; ad: AdView } | Fail> {
  const r = await ownRow(user.id, id);
  if (!r) return fail(404, 'not_found', 'Ad not found.');
  const p = PatchBody.safeParse(raw);
  if (!p.success) return fail(400, 'invalid_body', p.error.issues[0]?.message ?? 'Invalid body');
  if (r.status !== 'draft') return fail(409, 'not_editable', 'This ad has started; edit a copy instead.');
  const shots = shotsOf(r);
  for (const e of p.data.shots ?? []) {
    const s = shots.find((x) => x.n === e.n);
    if (!s) continue;
    if (e.title !== undefined) s.title = e.title;
    if (e.framePrompt !== undefined) s.framePrompt = e.framePrompt;
    if (e.motionPrompt !== undefined) s.motionPrompt = e.motionPrompt;
    if (e.removed !== undefined) s.removed = e.removed;
  }
  const kept = shots.filter((s) => !s.removed).length;
  if (kept < 2) return fail(400, 'too_few_shots', 'Keep at least 2 shots.');
  const text = (p.data.shots ?? []).map((e) => [e.title, e.framePrompt, e.motionPrompt].filter(Boolean).join('\n')).join('\n').trim();
  if (text) {
    const mod = await moderatePrompt(user.id, text);
    if (!mod.allowed) return fail(422, 'prompt_blocked', blockedMessage(mod));
  }
  const tier = (p.data.tier ?? r.tier) as AdTier;
  const aspect = p.data.aspect ?? r.aspect;
  if (tier !== r.tier) shots.forEach((s, i) => Object.assign(s, defaultTrim(tier, i === shots.length - 1)));
  const q = await adQuote(user.id, tier, aspect, kept);
  if ('ok' in q) return q;
  const { data } = await createServiceClient().from('product_ads').update({
    shots: shots as unknown as Json, tier, aspect, quote: q.total, ...(p.data.title ? { title: p.data.title } : {}), updated_at: now(),
  }).eq('id', r.id).eq('status', 'draft').select('*').single();
  return { ok: true, ad: await toView((data ?? r) as Row) };
}

// ---------------------------------------------------------------- start («شغّل» after the price was shown)
export async function startAd(user: User, id: string, raw: unknown): Promise<{ ok: true; ad: AdView } | Fail> {
  const r = await ownRow(user.id, id);
  if (!r) return fail(404, 'not_found', 'Ad not found.');
  if (r.status !== 'draft') return fail(409, 'already_started', 'This ad has already started.');
  const confirm = z.object({ confirmQuote: z.number().int().min(0) }).safeParse(raw);
  if (!confirm.success) return fail(400, 'confirm_required', 'Confirm the price first.');
  const q = await adQuote(user.id, r.tier as AdTier, r.aspect, live(r).length);
  if ('ok' in q) return q;
  if (q.total !== confirm.data.confirmQuote) return fail(409, 'price_changed', 'The price changed. Check it and confirm again.', { quote: q.total });
  const sb = createServiceClient();
  const { count } = await sb.from('product_ads').select('id', { count: 'exact', head: true }).eq('user_id', user.id).in('status', ['running', 'composing']);
  if ((count ?? 0) >= MAX_ACTIVE_ADS) return fail(429, 'ads_limit', `You can make ${MAX_ACTIVE_ADS} ads at a time. Wait for one to finish.`);
  const { data: w } = await sb.from('wallets').select('balance').eq('user_id', user.id).maybeSingle();
  if ((w?.balance ?? 0) < q.total) return fail(402, 'insufficient_credits', 'Not enough credits.', { needed: q.total, balance: w?.balance ?? 0 });
  const { data: started } = await sb.from('product_ads').update({ status: 'running', quote: q.total, error: null, updated_at: now() }).eq('id', r.id).eq('status', 'draft').select('*').maybeSingle();
  if (!started) return fail(409, 'already_started', 'This ad has already started.');
  const next = await advanceAd(started as Row, user);
  return { ok: true, ad: await toView(next) };
}

// ---------------------------------------------------------------- advance (user polls + cron)
async function genState(userId: string, id: string): Promise<{ status: string; assetId?: string; error?: string } | null> {
  const sb = createServiceClient();
  const { data } = await sb.from('generations').select('status, error').eq('id', id).eq('user_id', userId).maybeSingle();
  if (!data) return null;
  if (data.status !== 'succeeded') return { status: data.status, error: data.error ?? undefined };
  const { data: a } = await sb.from('assets').select('id').eq('generation_id', id).eq('user_id', userId).order('created_at').limit(1).maybeSingle();
  return { status: 'succeeded', assetId: a?.id };
}

const TERMINAL_FAIL = new Set(['failed', 'canceled']);
/** codes that mean "not now" (try again on the next tick), not "this shot failed" */
const LATER = new Set(['concurrency_limit', 'rate_limited', 'generation_paused', 'capacity_reached', 'provider_unavailable', 'audio_unavailable']);

async function userOf(userId: string): Promise<User | null> {
  const sb = createServiceClient();
  const [{ data: au }, { data: profile }] = await Promise.all([sb.auth.admin.getUserById(userId), sb.from('profiles').select('*').eq('user_id', userId).maybeSingle()]);
  if (!au?.user || !profile || profile.status !== 'active') return null;
  return toUser(au.user, profile);
}

/**
 * Move a running ad one step: check its generations, start the next ones the plan allows, and start the join once
 * every kept shot is ready. Safe to call from several places: each start is recorded on the row before the next.
 */
export async function advanceAd(r0: Row, who?: User): Promise<Row> {
  if (r0.status !== 'running') return r0;
  const user = who ?? (await userOf(r0.user_id));
  if (!user) return r0;
  const sb = createServiceClient();
  // lease: another call is moving this ad right now → just show what is there
  const { data: leased } = await sb.from('product_ads').update({ advancing_until: new Date(Date.now() + 90_000).toISOString() })
    .eq('id', r0.id).eq('status', 'running').or(`advancing_until.is.null,advancing_until.lt.${now()}`).select('*').maybeSingle();
  if (!leased) return r0;
  const r = leased as Row;
  await refreshActiveFor(r.user_id).catch(() => {});
  const t = AD_TIERS[r.tier as AdTier] ?? AD_TIERS.standard;
  const shots = shotsOf(r);
  const music = musicOf(r);
  let blocked = false; // a "not now" answer: stop starting more this round
  let changed = false;

  const start = async (body: Record<string, unknown>): Promise<{ id?: string; later?: boolean; error?: string }> => {
    if (blocked) return { later: true };
    let res;
    try {
      res = await startGeneration(user, body, { adPart: true });
    } catch (e) {
      console.error('[product-ad] start', r.id, (e as Error).message);
      blocked = true;
      return { later: true };
    }
    if (res.ok) return { id: res.generation.id };
    if (LATER.has(res.code)) { blocked = true; return { later: true }; }
    return { error: res.code === 'insufficient_credits' ? 'credits' : res.message.slice(0, 160) };
  };

  for (const s of shots) {
    if (s.removed || s.status === 'done' || s.status === 'failed') continue;
    if (s.status === 'frame' && s.frameGenId) {
      const g = await genState(r.user_id, s.frameGenId);
      if (g?.status === 'succeeded' && g.assetId) {
        const v = await start({ tool: 'video.create', prompt: s.motionPrompt, params: { model: t.videoModel, duration: t.duration, resolution: t.videoRes, aspectRatio: r.aspect }, inputs: [{ kind: 'image', url: `asset:${g.assetId}` }] });
        if (v.id) { s.videoGenId = v.id; s.status = 'video'; changed = true; } else if (v.error) { s.status = 'failed'; s.error = v.error; changed = true; }
      } else if (!g || TERMINAL_FAIL.has(g.status) || (g.status === 'succeeded' && !g.assetId)) {
        s.status = 'failed'; s.error = g?.error?.slice(0, 160) ?? 'frame failed'; s.frameGenId = undefined; changed = true;
      }
    } else if (s.status === 'video' && s.videoGenId) {
      const g = await genState(r.user_id, s.videoGenId);
      if (g?.status === 'succeeded') { s.status = 'done'; changed = true; } else if (!g || TERMINAL_FAIL.has(g.status)) { s.status = 'failed'; s.error = g?.error?.slice(0, 160) ?? 'clip failed'; changed = true; }
    } else if (s.status === 'pending') {
      const inputs = s.products.map((n) => r.product_asset_ids[n - 1]).filter(Boolean).map((id) => ({ kind: 'image', url: `asset:${id}` }));
      const f = await start({ tool: 'image.create', prompt: s.framePrompt, params: { model: FRAME_MODEL, resolution: t.frameRes, aspectRatio: r.aspect, numImages: 1 }, inputs });
      if (f.id) { s.frameGenId = f.id; s.status = 'frame'; changed = true; } else if (f.error) { s.status = 'failed'; s.error = f.error; changed = true; }
    }
  }
  if (!music.genId && music.status !== 'failed' && music.prompt) {
    const m = await start({ tool: 'audio.music', prompt: music.prompt, params: { model: MUSIC.model, duration: MUSIC.duration } });
    if (m.id) { music.genId = m.id; music.status = 'running'; changed = true; } else if (m.error) { music.status = 'failed'; music.error = m.error; changed = true; }
  } else if (music.genId && music.status === 'running') {
    const g = await genState(r.user_id, music.genId);
    if (g?.status === 'succeeded') { music.status = 'done'; changed = true; } else if (!g || TERMINAL_FAIL.has(g.status)) { music.status = 'failed'; changed = true; }
  }

  const kept = shots.filter((s) => !s.removed);
  const ready = kept.length >= 2 && kept.every((s) => s.status === 'done') && (music.status === 'done' || music.status === 'failed' || !music.prompt);
  // nothing left moving and some shot failed → «failed» (frees the slot; the user retries or drops that shot)
  const moving = kept.some((s) => s.status === 'pending' || s.status === 'frame' || s.status === 'video') || music.status === 'running';
  const stuck = !ready && !moving && kept.some((s) => s.status === 'failed');
  let row = r;
  const { data } = await sb.from('product_ads').update({
    ...(changed ? { shots: shots as unknown as Json, music: music as unknown as Json, updated_at: now() } : {}), advancing_until: null,
    ...(stuck ? { status: 'failed', error: 'shots: some shots failed', updated_at: now() } : {}),
  }).eq('id', r.id).select('*').maybeSingle();
  if (data) row = data as Row;
  if (ready) after(async () => { await composeAndStore(r.id); });
  return row;
}

/** Cron: move every running ad (and re-claim a join a restart left behind). */
export async function advanceActiveAds(limit = 20): Promise<number> {
  const { data } = await createServiceClient().from('product_ads').select('*').in('status', ['running', 'composing']).order('updated_at').limit(limit);
  let n = 0;
  for (const r of (data ?? []) as Row[]) {
    if (r.status === 'composing') {
      if (r.compose_started_at && Date.now() - Date.parse(r.compose_started_at) > 25 * 60_000) after(async () => { await composeAndStore(r.id); });
      continue;
    }
    await advanceAd(r).catch((e) => console.error('[product-ad] advance', r.id, (e as Error).message));
    n++;
  }
  return n;
}

// ---------------------------------------------------------------- read / list / retry
export async function getAd(user: User, id: string): Promise<AdView | null> {
  let r = await ownRow(user.id, id);
  if (!r) return null;
  if (r.status === 'running') r = await advanceAd(r, user);
  return toView(r);
}

export async function listAds(user: User): Promise<AdView[]> {
  const { data } = await createServiceClient().from('product_ads').select('*').eq('user_id', user.id).order('created_at', { ascending: false }).limit(20);
  return Promise.all(((data ?? []) as Row[]).map(toView));
}

/** «أعد اللقطة دي بس»: a failed shot runs again (its failed parts were refunded); a made frame is kept. */
export async function retryShot(user: User, id: string, n: number): Promise<{ ok: true; ad: AdView } | Fail> {
  const r = await ownRow(user.id, id);
  if (!r) return fail(404, 'not_found', 'Ad not found.');
  if (r.status !== 'running' && !(r.status === 'failed' && r.error?.startsWith('shots:'))) return fail(409, 'not_retryable', 'Nothing to retry.');
  const shots = shotsOf(r);
  const s = shots.find((x) => x.n === n && !x.removed);
  if (!s || s.status !== 'failed') return fail(409, 'not_retryable', 'This shot did not fail.');
  if (!(await rateLimit('gen:user', user.id))) return fail(429, 'rate_limited', 'Too many requests. Wait a moment.');
  const frame = s.frameGenId ? await genState(r.user_id, s.frameGenId) : null;
  s.status = frame?.status === 'succeeded' && frame.assetId ? 'frame' : 'pending';
  if (s.status === 'pending') s.frameGenId = undefined;
  s.videoGenId = undefined;
  s.error = undefined;
  const { data } = await createServiceClient().from('product_ads').update({ shots: shots as unknown as Json, status: 'running', error: null, updated_at: now() }).eq('id', r.id).select('*').single();
  const next = await advanceAd(data as Row, user);
  return { ok: true, ad: await toView(next) };
}

/** Drop a failed shot and go on with the others (at least 2). */
export async function removeFailedShot(user: User, id: string, n: number): Promise<{ ok: true; ad: AdView } | Fail> {
  const r = await ownRow(user.id, id);
  if (!r) return fail(404, 'not_found', 'Ad not found.');
  if (r.status !== 'running' && !(r.status === 'failed' && r.error?.startsWith('shots:'))) return fail(409, 'not_editable', 'Nothing to change.');
  const shots = shotsOf(r);
  const s = shots.find((x) => x.n === n && !x.removed);
  if (!s || s.status !== 'failed') return fail(409, 'not_editable', 'Only a failed shot can be dropped now.');
  if (shots.filter((x) => !x.removed).length <= 2) return fail(400, 'too_few_shots', 'Keep at least 2 shots.');
  s.removed = true;
  const { data } = await createServiceClient().from('product_ads').update({ shots: shots as unknown as Json, status: 'running', error: null, updated_at: now() }).eq('id', r.id).select('*').single();
  const next = await advanceAd(data as Row, user);
  return { ok: true, ad: await toView(next) };
}

/** The join failed (not the shots): try it again, free. */
export async function recompose(user: User, id: string): Promise<{ ok: true; ad: AdView } | Fail> {
  const r = await ownRow(user.id, id);
  if (!r) return fail(404, 'not_found', 'Ad not found.');
  if (r.status !== 'failed' || !r.error?.startsWith('compose:')) return fail(409, 'not_retryable', 'Nothing to retry.');
  after(async () => { await composeAndStore(r.id); });
  return { ok: true, ad: await toView({ ...r, status: 'composing', error: null }) };
}
