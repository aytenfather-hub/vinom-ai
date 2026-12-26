import 'server-only';
import { after } from 'next/server';
import { createServiceClient } from '@/lib/supabase/admin';
import { siteUrl, supabasePublic } from '@/lib/env';
import { quote, PricingError, toolSchemas, ttsChars, type ToolId } from '@/config/pricing';
import { getPlan } from '@/config/plans';
import { EDIT_TOOL_MODEL, getModel, durationsFor } from '@/lib/catalog/models';
import { getPreset } from '@/lib/catalog/presets';
import { createGenerationBody } from '@/lib/server/jobs';
import { findClientPriceKey } from '@/lib/server/http';
import { rateLimit } from '@/lib/server/rate-limit';
import type { Generation, MediaOutput, User } from '@/lib/types';
import type { Database, Json } from '@/lib/supabase/types';
import { liveCatalog } from './catalog';
import { maxImagesFor, NEEDS_IMAGE, relightEditPrompt } from './inputs';
import { parseInputRef } from './input-ref';
import { blockedMessage, featureOn, moderatePrompt, reviewImage, translatePrompt, type ReviewResult } from './agents';
import { needsTranslation, providerText, REVIEW_REFUND_MESSAGE, reviewOutcome } from '@/lib/catalog/prompt-language';
import { integrations } from '@/lib/env';
import { filmCastPrompt, filmShotAsVideo, FILM_LIVE_FLAG } from '@/lib/film-shot';
import { checkUserCap } from './user-cap';
import { sfxProviderPrompt } from './sfx-guard';
import { routesFor, submitWithFallback, cooldown } from './router';
import { MAINTENANCE_MESSAGE, MAINTENANCE_REFUND_MESSAGE, noRouteReason } from './provider-health';
import { audioPaused, estimateElevenCredits, getElevenQuota, markElevenExhausted, refreshElevenQuota } from './quota';
import * as replicate from './replicate';
import * as fal from './fal';
import { download, GEN_BUCKET, signPaths, storeFile, UPLOAD_BUCKET, type StoredAsset } from './storage';
import { getObject, putObject, removeObjects, signObject } from '@/lib/server/storage';
import { ProviderError, TIMEOUT_SEC, type GenRequest, type MediaKind, type PollResult, type ProviderId } from './types';
import { applyWatermark } from './watermark';
import { checkMediaSafety, RESULT_BLOCKED_MESSAGE, RESULT_UNCHECKED_MESSAGE } from './safety';
import { makePoster, postersOn } from './poster';
import { fitToFrame, outpaintCanvas, renderMaskPng, strokesSchema, type OutpaintDir } from './mask';
import { lipsyncProblem } from '@/lib/catalog/lipsync';
import { cloneSampleProblem } from '@/lib/catalog/clone';
import { DUB_MODEL, dubProblem } from '@/lib/catalog/dub';
import { appJob } from '@/lib/catalog/app-recipes';
import { mp4Info, sniff } from '@/lib/server/media/sniff';
import type { Cue } from '@/lib/subtitles/cues';
import { flagOn } from '@/lib/server/admin-users';
import { mentionedCharacters } from './characters-real';
import { liveOrAdmin } from './characters-gate';
import { AD_DURATIONS, AD_MODEL, adAspect, adProviderPrompt } from '@/lib/catalog/ad-styles';
import { characterPrompt, hasMention, planCharacterRefs } from '@/lib/characters/prompt';
import { noteFirstUse } from '@/lib/server/billing/evidence';
import { effectivePlanId, PLAN_COLUMNS } from '@/lib/plan-grant';

/**
 * Real generation pipeline (step 2.4).
 *
 *   POST → validate → moderation → server quote (live prices) → start_generation (ONE transaction:
 *   pause switch, plan concurrency, balance, daily provider cap, credit hold) → provider (router + fallback)
 *   → webhook / poll → copy outputs to Storage (magic bytes) → finish_generation (capture or refund, once).
 *
 * Every failure after the hold refunds automatically: provider error, invalid output, timeout, user cancel.
 */
type GenRow = Database['public']['Tables']['generations']['Row'];

/** Tools that run for real in this step. The rest of the studio answers "coming soon" in real mode. */
export const REAL_TOOLS = new Set<string>(['image.create', 'video.create', 'audio.tts', 'audio.clone', 'audio.dub', 'audio.sfx', 'audio.music', 'audio.song', 'edit.image', 'edit.subtitles', 'video.lipsync', 'video.motion', 'apps.run', 'edit.video', 'mstudio.ad']);
const EDIT_IMAGE_REAL = new Set(['upscale-image', 'remove-bg', 'inpaint', 'outpaint', 'relight']);
const EDIT_VIDEO_REAL = new Set(['upscale-video']);
/** longest clip the video upscaler takes (4K: 30 s × 13 ✦ = 390 ✦) */
const UPSCALE_VIDEO_MAX_SEC = 30;
/** Wan Animate: the output is as long as the motion clip */
const MOTION_MAX_SEC = 10;

const kindOfTool = (tool: string): MediaKind => (tool.startsWith('video') || tool.startsWith('mstudio') || tool.startsWith('film') ? 'video' : tool.startsWith('audio') ? 'audio' : 'image');
export const toolsOfKind = (kind: string) => Object.keys(toolSchemas).filter((t) => kindOfTool(t) === kind);

export type StartResult =
  | { ok: true; generation: Generation }
  | { ok: false; status: number; code: string; message: string; needed?: number; balance?: number; reason?: string };

const failRes = (status: number, code: string, message = code): StartResult => ({ ok: false, status, code, message });

const webhookBase = () => {
  const s = siteUrl();
  return s.startsWith('https://') ? s : null; // providers cannot reach localhost
};

// ---------------------------------------------------------------- row → API shape
type StoredOutput = { id?: string; kind: MediaKind; path: string; thumbPath?: string; mime?: string; width?: number; height?: number; durationSec?: number };

export async function toGenerations(rows: GenRow[]): Promise<Generation[]> {
  const paths = rows.flatMap((r) => ((r.outputs as StoredOutput[] | null) ?? []).flatMap((o) => (o?.thumbPath ? [o.path, o.thumbPath] : [o?.path])));
  const signed = await signPaths(GEN_BUCKET, paths);
  return rows.map((r) => {
    const outs = ((r.outputs as StoredOutput[] | null) ?? []).filter((o) => o && o.path);
    const outputs: MediaOutput[] = outs
      .map((o, i) => ({ id: o.id ?? `${r.id}-${i}`, kind: o.kind, url: signed.get(o.path) ?? '', thumbUrl: o.kind === 'image' ? signed.get(o.path) : o.thumbPath ? signed.get(o.thumbPath) : undefined, width: o.width, height: o.height, durationSec: o.durationSec }))
      .filter((o) => o.url);
    return {
      id: r.id,
      userId: r.user_id,
      tool: r.tool,
      model: r.model_slug ?? r.tool,
      prompt: r.prompt,
      negativePrompt: r.negative_prompt ?? undefined,
      params: Object.fromEntries(Object.entries((r.params as Record<string, unknown>) ?? {}).filter(([k]) => k !== '_tp')), // the English copy stays on the server
      cost: r.cost,
      status: r.status,
      progress: r.progress,
      provider: r.provider_id ?? '',
      outputs,
      error: r.error ?? undefined,
      refunded: r.refunded || r.status === 'failed' || r.status === 'canceled',
      favorite: r.favorite,
      published: r.published,
      projectId: r.project_id ?? undefined,
      inputs: [],
      createdAt: r.created_at,
      startedAt: r.started_at ?? undefined,
      finishedAt: r.finished_at ?? undefined,
      deletedAt: r.deleted_at ?? undefined,
    } satisfies Generation;
  });
}

// ---------------------------------------------------------------- inputs (user's own uploads only)
/** Only the labels the studios send (start / end frame, @element1-9, source, background). */
const cleanLabel = (l?: string) => (l && /^(start|end|source|background|element[1-9])$/.test(l) ? l : undefined);

/** Width × height of one of the user's images: from the library row, else read from the file itself. */
async function imageSize(userId: string, ref: string, url: string): Promise<{ w: number; h: number } | null> {
  const { data: a } = await createServiceClient().from('assets').select('width, height').eq('id', ref.slice(6)).eq('user_id', userId).maybeSingle();
  if (a?.width && a?.height) return { w: a.width, h: a.height };
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(15000) });
    if (!r.ok) return null;
    const sharp = (await import('sharp')).default;
    const m = await sharp(Buffer.from(await r.arrayBuffer())).metadata();
    return m.width && m.height ? { w: m.width, h: m.height } : null;
  } catch { return null; }
}

async function resolveInputs(userId: string, inputs: { kind: MediaKind; url: string; label?: string }[]) {
  // `asset:<id>`, or our own signed Storage link to a file in the caller's folder (see input-ref.ts)
  const refs = inputs.map((i) => parseInputRef(i.url, { supabaseUrl: supabasePublic().url, userId, buckets: [UPLOAD_BUCKET, GEN_BUCKET] }));
  if (refs.some((r) => !r)) return null; // only the user's own library is accepted
  const ids = refs.flatMap((r) => (r!.by === 'id' ? [r!.id] : []));
  const paths = refs.flatMap((r) => (r!.by === 'path' ? [r!.path] : []));
  const sb = createServiceClient();
  const cols = 'id, user_id, kind, source, storage_path, trashed_at';
  const [byIdQ, byPathQ] = await Promise.all([
    ids.length ? sb.from('assets').select(cols).in('id', ids).eq('user_id', userId) : Promise.resolve({ data: [] as never[] }),
    paths.length ? sb.from('assets').select(cols).in('storage_path', paths).eq('user_id', userId) : Promise.resolve({ data: [] as never[] }),
  ]);
  type Row = { id: string; user_id: string; kind: string; source: string; storage_path: string; trashed_at: string | null };
  const live = (rows: Row[] | null) => (rows ?? []).filter((a) => !a.trashed_at);
  const byId = new Map(live(byIdQ.data as Row[] | null).map((a) => [a.id, a]));
  const byPath = new Map(live(byPathQ.data as Row[] | null).map((a) => [a.storage_path, a]));
  const out: { kind: MediaKind; url: string; ref: string; label?: string; source: 'upload' | 'generation' }[] = [];
  for (const [idx, r] of refs.entries()) {
    const a = r!.by === 'id' ? byId.get(r!.id) : byPath.get(r!.path);
    if (!a) return null;
    const bucket = a.source === 'upload' ? UPLOAD_BUCKET : GEN_BUCKET;
    if (r!.by === 'path' && r!.bucket !== bucket) return null;
    const signedUrl = await signObject(bucket, a.storage_path, 2 * 3600);
    if (!signedUrl) return null;
    out.push({ kind: a.kind as MediaKind, url: signedUrl, ref: `asset:${a.id}`, source: a.source === 'upload' ? 'upload' : 'generation', ...(cleanLabel(inputs[idx].label) ? { label: cleanLabel(inputs[idx].label) } : {}) });
  }
  return out;
}

/**
 * Length of one of the user's videos, measured on the server: generated videos keep the length our server read
 * when it stored them; uploads (whose length the browser reported) are read again from the file's mp4 header.
 */
async function serverVideoInfo(userId: string, ref: string): Promise<{ sec: number; width?: number; height?: number; bytes: number } | null> {
  const id = ref.startsWith('asset:') ? ref.slice(6) : '';
  if (!id) return null;
  const sb = createServiceClient();
  const { data: a } = await sb.from('assets').select('source, storage_path, duration_sec, size_bytes, kind, width, height').eq('id', id).eq('user_id', userId).maybeSingle();
  if (!a || a.kind !== 'video') return null;
  const bytes = Number(a.size_bytes ?? 0);
  const dims = { width: Number(a.width) || undefined, height: Number(a.height) || undefined };
  if (a.source === 'generation' && Number(a.duration_sec) > 0) return { sec: Number(a.duration_sec), ...dims, bytes };
  if (bytes > 200 * 1024 * 1024) return null;
  const file = await getObject(a.source === 'upload' ? UPLOAD_BUCKET : GEN_BUCKET, a.storage_path);
  if (!file) return null;
  const info = mp4Info(file);
  const sec = info.durationSec;
  return sec && Number.isFinite(sec) && sec > 0 ? { sec, width: info.width ?? dims.width, height: info.height ?? dims.height, bytes: bytes || file.byteLength } : null;
}
async function serverVideoSeconds(userId: string, ref: string): Promise<number | null> {
  return (await serverVideoInfo(userId, ref))?.sec ?? null;
}


async function canFileInto(userId: string, projectId: string) {
  const sb = createServiceClient();
  const { data: p } = await sb.from('projects').select('id, user_id').eq('id', projectId).maybeSingle();
  if (!p) return false;
  if (p.user_id === userId) return true;
  const { data: m } = await sb.from('project_members').select('role, accepted').eq('project_id', projectId).eq('user_id', userId).maybeSingle();
  return !!m && m.accepted && (m.role === 'owner' || m.role === 'edit');
}


export async function startGeneration(
  user: User,
  rawBody: unknown,
  /** server-only switches (never read from the request body). `adPart`: a shot or frame of a product ad. */
  opts: { testModelOff?: boolean; testReviewFail?: boolean; adPart?: boolean } = {},
): Promise<StartResult> {
  const priceKey = findClientPriceKey(rawBody);
  if (priceKey) return failRes(400, 'client_cost_forbidden', `Field "${priceKey}" is not allowed: cost is computed by the server.`);
  const parsed = createGenerationBody.safeParse(rawBody);
  if (!parsed.success) {
    const i = parsed.error.issues[0];
    return failRes(400, 'invalid_body', i ? `${i.path.length ? `${i.path.join('.')}: ` : ''}${i.message}` : 'Invalid body');
  }
  let body = parsed.data;
  // Film Studio shot: a paid stage, admins only until film.live is on; runs as an ordinary video generation
  if (body.tool === 'film.shot') {
    if (!opts.testModelOff && !(await liveOrAdmin(FILM_LIVE_FLAG, user))) return failRes(403, 'film_locked', 'Film Studio generation is open to admins only for now.');
    // film.cast: a film's characters go with every shot as their name and saved description (video models take no
    // character photos here; the start frame carries the face). Without the switch: the earlier "image only" answer.
    if (hasMention(body.prompt) && (opts.testModelOff || (await liveOrAdmin('film.cast', user)))) {
      const chars = await mentionedCharacters(user.id, body.prompt);
      if (chars.length) {
        if (!opts.testModelOff && !(await liveOrAdmin('characters.live', user))) return failRes(503, 'coming_soon', 'Characters are coming soon.');
        body = { ...body, prompt: filmCastPrompt(body.prompt, chars) };
      }
    }
    body = filmShotAsVideo(body as never) as typeof body;
  }
  const tool = body.tool as ToolId;
  if (!REAL_TOOLS.has(tool) || (tool === 'edit.image' && !EDIT_IMAGE_REAL.has(String(body.params.tool))) || (tool === 'edit.video' && !EDIT_VIDEO_REAL.has(String(body.params.tool)))) return failRes(503, 'coming_soon', 'Coming soon');

  if (!(await rateLimit('gen:user', user.id)) || !(await rateLimit('gen:user:day', user.id))) return failRes(429, 'rate_limited', 'Too many requests. Wait a moment and try again.');

  // server-owned params: never trust the client for anything that changes the price
  const params: Record<string, unknown> = { ...body.params };
  const prompt = body.prompt.trim();
  // mini-apps: the browser sends app, style and the user's text; the server builds the real job and prices it as
  // the underlying model (the record keeps tool 'apps.run' so the app's history finds it)
  const app = tool === 'apps.run' ? appJob(String(params.app ?? ''), params.style, prompt) : null;
  if (tool === 'apps.run') {
    if (!app) return failRes(503, 'coming_soon', 'Coming soon');
    if (!opts.testModelOff && !(await featureOn('apps.live'))) return failRes(503, 'coming_soon', 'Coming soon');
    if (app.textRequired && !prompt) return failRes(400, 'prompt_required', 'Write the text first.');
    for (const k of Object.keys(params)) if (k !== 'app' && k !== 'style') delete params[k];
    Object.assign(params, app.params, { outputs: 1 });
  }
  const priceTool = (app ? app.tool : tool) as ToolId;
  if (tool === 'audio.tts' || tool === 'audio.clone') {
    if (!prompt) return failRes(400, 'prompt_required', 'Write the text to speak.');
    params.chars = ttsChars(prompt); // billed on the real text, not on what the browser says (same rule as the film page)
  }
  if (tool === 'audio.clone') {
    if (!opts.testModelOff && !(await featureOn('audio.clone'))) return failRes(503, 'coming_soon', 'Coming soon');
    // explicit consent, enforced here and not only in the studio
    if (params.consent !== true) return failRes(400, 'consent_required', 'Voice cloning needs your consent that this is your own voice.');
  }
  // video: a preset or a start frame is enough (the studio allows it); the preset's hidden prompt is added here
  const preset = tool === 'video.create' && typeof params.preset === 'string' ? getPreset(params.preset) : undefined;
  const promptOptional = tool === 'apps.run' || tool === 'mstudio.ad' || tool === 'edit.image' || tool === 'edit.video' || tool === 'edit.subtitles' || tool === 'video.lipsync' || tool === 'audio.dub' || tool === 'video.motion' || (tool === 'video.create' && (!!preset || !!body.inputs?.some((i) => i.kind === 'image')));
  if (!promptOptional && !prompt) return failRes(400, 'prompt_required', 'Write a prompt first.');
  let providerPrompt = app ? app.prompt : [prompt, preset?.kind === 'video' ? preset.hiddenPrompt : ''].filter(Boolean).join(', ') || (tool === 'video.create' ? 'natural, coherent motion, high quality' : prompt);
  const schema = toolSchemas[priceTool];
  const sp = schema.safeParse(params);
  if (!sp.success) return failRes(400, 'invalid_params', sp.error.issues[0]?.message ?? 'Invalid params');
  const p = sp.data as Record<string, unknown>;
  const model = app ? app.model : tool === 'mstudio.ad' ? AD_MODEL : tool === 'edit.image' || tool === 'edit.video' ? EDIT_TOOL_MODEL[String(p.tool)] : tool === 'audio.dub' ? DUB_MODEL : String(p.model);
  params.model = model;
  const def = getModel(model);
  const live = await liveCatalog();
  const lm = live.models[model];
  if (!def || !lm || (!lm.enabled && !opts.testModelOff) || (lm.comingSoon && !opts.testModelOff)) return failRes(400, 'model_unavailable', 'This model is not available yet.');
  const kind = def.kind;

  // per-model limits
  if (tool === 'image.create' && Number(p.numImages ?? 1) > maxImagesFor(model)) return failRes(400, 'invalid_params', `This model makes ${maxImagesFor(model)} image per request.`);
  if (kind === 'video' && priceTool === 'video.create') {
    const allowed = durationsFor(def, String(p.resolution));
    if (allowed.length && !allowed.includes(Number(p.duration))) return failRes(400, 'invalid_params', `Duration: ${allowed.join(', ')} seconds.`);
  }
  if (kind === 'video' && def.resolutions.length && !def.resolutions.includes(String(p.resolution))) return failRes(400, 'invalid_params', 'This resolution is not available for this model.');

  if (tool === 'mstudio.ad') {
    if (!opts.testModelOff && !(await liveOrAdmin('mstudio.live', user))) return failRes(503, 'coming_soon', 'Coming soon');
    if (!(AD_DURATIONS as readonly number[]).includes(Number(p.duration))) return failRes(400, 'invalid_params', `Duration: ${AD_DURATIONS.join(', ')} seconds.`);
    if ((body.inputs ?? []).length > 1 || (body.inputs ?? []).some((i) => i.kind !== 'image')) return failRes(400, 'invalid_input', 'Add one product photo.');
    params.aspectRatio = adAspect(String(p.aspectRatio));
    providerPrompt = adProviderPrompt(String(p.adType), prompt);
  }

  // characters: @handle adds that character's own photos as references (first), and the prompt says who is who
  let characterText = '';
  if (tool === 'image.create' && hasMention(prompt)) {
    const chars = await mentionedCharacters(user.id, prompt);
    if (chars.length) {
      if (!opts.testModelOff && !(await liveOrAdmin('characters.live', user))) return failRes(503, 'coming_soon', 'Characters are coming soon.');
      const userRefs = (body.inputs ?? []).filter((i) => i.kind === 'image').length;
      const plan = planCharacterRefs(model, chars, userRefs);
      if (!plan.ok) return failRes(400, plan.code, plan.message);
      const charInputs = plan.picks.flat().map((id) => ({ kind: 'image' as const, url: `asset:${id}`, label: 'character' }));
      body = { ...body, inputs: [...charInputs, ...(body.inputs ?? [])] };
      providerPrompt = characterPrompt(providerPrompt, chars, plan.picks.map((p) => p.length), userRefs);
      params.characters = chars.map((c) => c.handle);
      // the characters' saved names and descriptions go into the provider prompt: the moderator reads them too
      characterText = chars.map((c) => `${c.name} ${c.description}`.trim()).join('\n');
    }
  } else if (tool === 'video.create' && hasMention(prompt) && (await mentionedCharacters(user.id, prompt)).length) {
    return failRes(400, 'character_image_only', 'Characters work in Image for now: make a picture with the character, then animate it.');
  }

  // inputs: the caller's own library items only, signed for the provider
  const inputs = body.inputs?.length ? await resolveInputs(user.id, body.inputs.map((i) => ({ kind: i.kind, url: i.url, label: i.label }))) : [];
  if (inputs === null) return failRes(400, 'invalid_input', 'Input media not found.');
  /** provider-only inputs made here (an inpaint mask): sent with the job, not kept as library references */
  const providerExtra: { kind: MediaKind; url: string; label?: string }[] = [];
  if (tool === 'mstudio.ad' && inputs[0]?.kind === 'image') {
    // the product photo is fitted (not cropped) into the ad's frame: Seedance follows the first frame's shape
    const res = await fetch(inputs[0].url, { signal: AbortSignal.timeout(20_000) }).catch(() => null);
    const framed = res?.ok ? await fitToFrame(Buffer.from(await res.arrayBuffer()), String(params.aspectRatio)).catch(() => null) : null;
    if (framed) {
      const path = await putObject(GEN_BUCKET, `${user.id}/frames/${crypto.randomUUID()}.jpg`, new Uint8Array(framed), 'image/jpeg');
      const signedFrame = await signObject(GEN_BUCKET, path, 2 * 3600);
      if (signedFrame) inputs[0].url = signedFrame; // provider only; the stored input stays the library photo
    }
  }
  if ((NEEDS_IMAGE.has(model) || app?.needsImage) && !inputs.some((i) => i.kind === 'image')) return failRes(400, 'image_required', 'Add an image first.');
  if (app && inputs.length > (app.needsImage ? 1 : 0)) return failRes(400, 'invalid_input', 'This app takes one photo.');
  if (app?.endOnInput && inputs[0]) {
    inputs[0].label = 'start';
    inputs.push({ ...inputs[0], label: 'end' });
  }
  if (tool === 'edit.subtitles') {
    if (!opts.testModelOff && !(await featureOn('studio.video_editor'))) return failRes(503, 'coming_soon', 'Coming soon');
    // one video of the user's own; the billed length is measured here, never taken from the browser
    if (inputs.length !== 1 || inputs[0].kind !== 'video') return failRes(400, 'invalid_input', 'Choose one video.');
    const sec = await serverVideoSeconds(user.id, inputs[0].ref);
    if (!sec) return failRes(400, 'invalid_input', 'We could not read this video’s length. Try an MP4 file.');
    if (sec > 600) return failRes(400, 'invalid_params', 'Subtitles work on videos up to 10 minutes.');
    params.duration = Math.max(1, Math.ceil(sec));
  } else if (tool === 'video.lipsync') {
    if (!opts.testModelOff && !(await featureOn('studio.lipsync'))) return failRes(503, 'coming_soon', 'Coming soon');
    // exactly one video and one voice, both the user's own; length, size and format are checked here before any charge
    const vid = inputs.filter((i) => i.kind === 'video');
    const aud = inputs.filter((i) => i.kind === 'audio');
    if (inputs.length !== 2 || vid.length !== 1 || aud.length !== 1) return failRes(400, 'invalid_input', 'Choose one video and one voice file.');
    const info = await serverVideoInfo(user.id, vid[0].ref);
    if (!info) return failRes(400, 'invalid_input', 'We could not read this video. Try an MP4 file.');
    const { data: au } = await createServiceClient().from('assets').select('size_bytes, mime_type').eq('id', aud[0].ref.slice(6)).eq('user_id', user.id).maybeSingle();
    const problem = lipsyncProblem(info, { bytes: Number(au?.size_bytes ?? 0), mime: String(au?.mime_type ?? '') });
    if (problem) return failRes(400, 'invalid_input', problem);
    params.duration = Math.min(10, Math.max(1, Math.ceil(info.sec - 0.05)));
  } else if (tool === 'audio.dub') {
    if (!opts.testModelOff && !(await featureOn('audio.dub'))) return failRes(503, 'coming_soon', 'Coming soon');
    // v1: one video of the user's own; the billed length is measured here, never taken from the browser
    if (inputs.length !== 1 || inputs[0].kind !== 'video') return failRes(400, 'invalid_input', 'Dubbing works on one video for now.');
    const info = await serverVideoInfo(user.id, inputs[0].ref);
    const problem = dubProblem({ sec: info?.sec ?? 0, bytes: info?.bytes ?? 0 }, String(params.sourceLang ?? 'auto'), String(params.targetLang ?? ''));
    if (problem) return failRes(400, 'invalid_params', problem);
    params.duration = Math.max(1, Math.ceil((info?.sec ?? 1) - 0.05));
  } else if (tool === 'video.motion') {
    // one character image + one motion clip, both the user's own; the output is as long as the clip, measured here
    const vid = inputs.filter((i) => i.kind === 'video');
    const img = inputs.filter((i) => i.kind === 'image');
    if (inputs.length !== 2 || vid.length !== 1 || img.length !== 1) return failRes(400, 'invalid_input', 'Choose one character image and one motion video.');
    const sec = await serverVideoSeconds(user.id, vid[0].ref);
    if (!sec) return failRes(400, 'invalid_input', 'We could not read this video’s length. Try an MP4 file.');
    if (sec > MOTION_MAX_SEC + 0.5) return failRes(400, 'invalid_params', `The motion video can be up to ${MOTION_MAX_SEC} seconds.`);
    params.duration = Math.min(MOTION_MAX_SEC, Math.max(3, Math.ceil(sec - 0.05)));
    params.resolution = '720p';
  } else if (tool === 'audio.clone') {
    // exactly one voice sample of the user's own, small enough to send as-is
    if (inputs.length !== 1 || inputs[0].kind !== 'audio') return failRes(400, 'invalid_input', 'Choose one voice sample.');
    const { data: au } = await createServiceClient().from('assets').select('size_bytes, mime_type').eq('id', inputs[0].ref.slice(6)).eq('user_id', user.id).maybeSingle();
    const problem = cloneSampleProblem({ bytes: Number(au?.size_bytes ?? 0), mime: String(au?.mime_type ?? '') });
    if (problem) return failRes(400, 'invalid_input', problem);
  } else if (tool === 'edit.video' && p.tool === 'upscale-video') {
    // one video of the user's own; its length and size are measured here, the upscale factor follows from them
    if (inputs.length !== 1 || inputs[0].kind !== 'video') return failRes(400, 'invalid_input', 'Choose one video.');
    const info = await serverVideoInfo(user.id, inputs[0].ref);
    if (!info) return failRes(400, 'invalid_input', 'We could not read this video. Try an MP4 file.');
    if (info.sec > UPSCALE_VIDEO_MAX_SEC + 0.5) return failRes(400, 'invalid_params', `Upscaling works on videos up to ${UPSCALE_VIDEO_MAX_SEC} seconds.`);
    const short = Math.min(info.width ?? 0, info.height ?? 0);
    if (!short) return failRes(400, 'invalid_input', 'We could not read this video’s size. Try an MP4 file.');
    const factor = upscaleFactor(short, String(p.targetResolution));
    if (!factor) return failRes(400, 'invalid_params', `This video is already ${p.targetResolution} or sharper.`);
    params.duration = Math.max(1, Math.ceil(info.sec - 0.05));
    params.upscaleFactor = factor;
    params.sourceSize = `${info.width}x${info.height}`;
  } else if (tool === 'edit.image' && p.tool === 'relight') {
    // one image of the user's own
    if (inputs.length !== 1 || inputs[0].kind !== 'image') return failRes(400, 'invalid_input', 'Choose one image.');
    const size = await imageSize(user.id, inputs[0].ref, inputs[0].url);
    if (!size) return failRes(400, 'invalid_input', 'We could not read this image. Try a JPG or PNG file.');
    // an identity-keeping edit told where the light comes from; the image keeps its own shape
    providerPrompt = relightEditPrompt(prompt, p);
  } else if (tool === 'edit.image' && (p.tool === 'inpaint' || p.tool === 'outpaint')) {
    // one image of the user's own; the mask / canvas is computed here from its real size, never taken from the browser
    if (inputs.length !== 1 || inputs[0].kind !== 'image') return failRes(400, 'invalid_input', 'Choose one image.');
    const size = await imageSize(user.id, inputs[0].ref, inputs[0].url);
    if (!size) return failRes(400, 'invalid_input', 'We could not read this image. Try a JPG or PNG file.');
    if (p.tool === 'inpaint') {
      const st = strokesSchema.safeParse(params.maskStrokes);
      if (!st.success) return failRes(400, 'invalid_params', 'Paint over the area you want to change first.');
      const { png, coverage } = await renderMaskPng(st.data, size.w, size.h);
      if (coverage < 0.3) return failRes(400, 'invalid_params', 'Paint over the area you want to change first.');
      if (coverage > 97) return failRes(400, 'invalid_params', 'The mask covers the whole image. Leave some of it unpainted.');
      const path = await putObject(GEN_BUCKET, `${user.id}/masks/${crypto.randomUUID()}.png`, new Uint8Array(png), 'image/png');
      const signedMask = await signObject(GEN_BUCKET, path, 2 * 3600);
      if (!signedMask) throw new Error('mask could not be signed');
      providerExtra.push({ kind: 'image', url: signedMask, label: 'mask' });
      delete params.maskStrokes; // large; the rendered mask is what was used
      params.maskCoverage = coverage;
      params.maskPath = path;
    } else {
      const dir = (['all', 'left', 'right', 'up', 'down'] as const).includes(params.direction as OutpaintDir) ? (params.direction as OutpaintDir) : 'all';
      const c = outpaintCanvas(size.w, size.h, String(params.aspectRatio ?? '16:9'), Number(params.expand ?? 1.4), dir);
      params.direction = dir;
      params.canvas = c.canvas;
      params.imageSize = c.size;
      params.imageLocation = c.location;
    }
  } else if (inputs.some((i) => i.kind !== 'image')) return failRes(400, 'invalid_input', 'Only images can be used as references here.');
  if (tool === 'video.create' && inputs.some((i) => i.label === 'end')) {
    if (!def.capabilities.includes('start-end-frame')) return failRes(400, 'invalid_input', 'This model has no end frame.');
    if (!inputs.some((i) => i.label === 'start')) return failRes(400, 'image_required', 'Add a start frame with the end frame.');
    if (def.endFrameMaxSec && Number(p.duration) > def.endFrameMaxSec) return failRes(400, 'invalid_params', `The end frame works up to ${def.endFrameMaxSec} seconds on this model.`);
  }

  if (body.projectId && !(await canFileInto(user.id, body.projectId))) return failRes(404, 'not_found', 'Project not found.');

  // moderation before any paid call
  // songs: the lyrics are sung out loud, so they are checked with the style
  // the moderator is told which reference images are the user's own (keeping your own face is a normal edit)
  const refImages = inputs.filter((i) => i.kind === 'image');
  const mod = await moderatePrompt(user.id, `${prompt}\n${body.negativePrompt ?? ''}${typeof params.lyrics === 'string' ? `\n${params.lyrics}` : ''}${characterText ? `\n${characterText}` : ''}`, null, {
    ownImages: refImages.length, ownUploads: refImages.filter((i) => i.source === 'upload').length,
  });
  if (!mod.allowed) return { ok: false, status: 422, code: 'prompt_blocked', message: blockedMessage(mod), reason: mod.category ?? mod.reason };

  // authoritative price (live table)
  const sb = createServiceClient();
  const { data: sub } = await sb.from('subscriptions').select(PLAN_COLUMNS).eq('user_id', user.id).maybeSingle();
  const plan = getPlan(effectivePlanId(sub));
  // Free-plan watermark (flag gen.watermark): decided here on the server, never taken from the client
  delete params._wm;
  // product-ad parts are marked once, on the joined ad (a mark on each frame would be animated and zoomed)
  if (plan.watermark && kind !== 'audio' && !opts.adPart && (await flagOn('gen.watermark', user))) params._wm = true;
  // Reviewer state is server-owned: never taken from the client. `_rvt` (self-test only) makes the first check count as failed.
  delete params._rv;
  delete params._rvt;
  delete params._tp; // the background translation is server-owned too
  if (opts.testReviewFail) params._rvt = true;
  let q;
  try {
    q = quote(priceTool, params, { planId: plan.id, planMaxResolution: plan.maxResolution, planBoostIncluded: plan.boostSpeed }, live.table);
  } catch (e) {
    if (e instanceof PricingError) return failRes(e.code === 'resolution_locked' ? 402 : 400, e.code, e.message);
    throw e;
  }

  // ElevenLabs monthly credits: refuse up front (no hold, no charge) when the plan cannot cover this job
  if (def.provider === 'elevenlabs') {
    const quota = await getElevenQuota();
    if (audioPaused(quota) || (quota?.remaining != null && quota.remaining < estimateElevenCredits(tool, model, params, prompt))) {
      return failRes(503, 'audio_unavailable', 'Audio is taking a short break until our voice credits renew. No credits were used.');
    }
  }

  const routes = await routesFor(model);
  if (!routes.length) {
    // paused by the owner or out of provider credit → say so plainly (no charge was made)
    const why = await noRouteReason(model).catch(() => 'busy' as const);
    // written to the server log, so a refused start can be explained later (no user data)
    console.warn(`[gen] no route: model=${model} reason=${why}`);
    if (why === 'maintenance' && (await balanceGuardOn())) return failRes(503, 'model_maintenance', MAINTENANCE_MESSAGE);
    return failRes(503, 'provider_unavailable', 'This model is busy right now. Please try again in a few minutes.');
  }

  // a spending cap set for this account on this site (e.g. the QA account on staging): refuse before any charge
  const capCheck = await checkUserCap(user.id, q.total);
  if (!capCheck.ok) return failRes(402, 'user_spend_cap', `This account may spend ${capCheck.cap} credits here and has used ${capCheck.spent}. No credits were used.`);

  const { data: started, error: startErr } = await sb.rpc('start_generation', {
    p_user: user.id,
    p_tool: tool,
    p_model: model,
    p_prompt: prompt,
    p_negative: body.negativePrompt ?? '',
    p_params: params as Json,
    p_inputs: inputs.map((i) => ({ kind: i.kind, ref: i.ref, ...(i.label ? { label: i.label } : {}) })) as Json,
    p_project: body.projectId ?? (null as unknown as string),
    p_cost: q.total,
    p_usd: q.providerUsd,
    p_provider: routes[0].provider,
    p_concurrency: plan.concurrency,
    p_timeout_sec: TIMEOUT_SEC[kind],
    p_description: `Generation · ${def.name}`,
    p_published: false,
  });
  if (startErr) throw startErr;
  const s = started?.[0];
  switch (s?.code) {
    case 'ok':
      break;
    case 'paused':
      return failRes(503, 'generation_paused', 'Generation is paused for maintenance. Please try again later.');
    case 'concurrency':
      return failRes(429, 'concurrency_limit', `Your plan allows ${plan.concurrency} generation(s) at a time.`);
    case 'spend_cap':
      return failRes(503, 'capacity_reached', 'We have reached today’s generation capacity. Please try again tomorrow.');
    case 'insufficient': {
      const { data: w } = await sb.from('wallets').select('balance').eq('user_id', user.id).maybeSingle();
      return { ok: false, status: 402, code: 'insufficient_credits', message: 'Not enough credits.', needed: q.total, balance: w?.balance ?? 0 };
    }
    default:
      throw new Error('start_generation returned nothing');
  }
  const genId = s.generation_id as string;

  // sound effects (flag audio.sfx_guard): English sound description + Scribe check, both after the reply (runSubmission)
  const speechGuard = tool === 'audio.sfx' && (await featureOn('audio.sfx_guard').catch(() => true));
  // dubbing (flag audio.dub_voice_guard): keep the speaker's gender — checked by pitch, library voice of the same gender if not
  const voiceGuard = tool === 'audio.dub' && (await featureOn('audio.dub_voice_guard').catch(() => false));
  // flag audio.dub_keyterms: dub through an ElevenLabs project that protects our brand name (see dub-project.ts)
  const keyterms = tool === 'audio.dub' && (await featureOn('audio.dub_keyterms').catch(() => false));
  const guardParams0 = speechGuard ? { ...params, speechGuard: true } : voiceGuard ? { ...params, voiceGuard: true } : params;
  // flag audio.pronunciation: every ElevenLabs text-to-speech call says VINOM right (see pronunciation.ts)
  const pron = (tool === 'audio.tts' || tool === 'audio.clone') && (await featureOn('audio.pronunciation').catch(() => false));
  const guardParams1 = keyterms ? { ...guardParams0, dubKeyterms: true } : guardParams0;
  const guardParams = pron ? { ...guardParams1, pronunciation: true } : guardParams1;
  const req: GenRequest = { generationId: genId, tool, model, kind, prompt: providerPrompt, negativePrompt: body.negativePrompt, params: guardParams, inputs: [...inputs.map(({ kind: k, url, label }) => ({ kind: k, url, ...(label ? { label } : {}) })), ...providerExtra] };
  const sync = routes[0].provider === 'elevenlabs';
  if (sync) {
    // ElevenLabs answers with the audio itself: reply now, run after the response is sent
    await sb.rpc('update_generation_progress', { p_gen: genId, p_status: 'running', p_progress: 10 });
    after(() => runSubmission(user.id, req, routes));
  } else {
    await runSubmission(user.id, req, routes);
  }
  const { data: row } = await sb.from('generations').select('*').eq('id', genId).single();
  const [gen] = await toGenerations([row as GenRow]);
  return { ok: true, generation: gen };
}

/**
 * Flag studio.translate_prompt: an Arabic description for a picture/video model that does not read Arabic is sent in
 * English (Claude Haiku, ~$0.00007). The customer's own words stay in the row's prompt; the English copy is kept in
 * params._tp for the reviewer's re-run. Any problem (no key, cap, outage) → the original words, as before.
 */
async function translatedRequest(userId: string, req: GenRequest): Promise<GenRequest> {
  if (!needsTranslation({ kind: req.kind, tags: getModel(req.model)?.tags, prompt: req.prompt })) return req;
  if (!integrations().anthropic || !(await featureOn('studio.translate_prompt').catch(() => false))) return req;
  try {
    const english = providerText(req.prompt, await translatePrompt(userId, req.prompt, req.generationId));
    if (english === req.prompt) return req;
    const sb = createServiceClient();
    const { data: g } = await sb.from('generations').select('params').eq('id', req.generationId).maybeSingle();
    await sb.from('generations').update({ params: { ...((g?.params as Record<string, unknown> | null) ?? {}), _tp: english } as NonNullable<Json> }).eq('id', req.generationId);
    return { ...req, prompt: english };
  } catch (e) {
    console.warn('[translate] kept the original words', req.generationId, (e as Error).message?.slice(0, 120));
    return req;
  }
}

async function runSubmission(userId: string, req: GenRequest, routes: Awaited<ReturnType<typeof routesFor>>) {
  const sb = createServiceClient();
  try {
    if (req.params.speechGuard === true) {
      const sfx = await sfxProviderPrompt(userId, req.prompt, req.generationId);
      req = { ...req, prompt: sfx.text, params: { ...req.params, sfxSource: sfx.source } };
    }
    req = await translatedRequest(userId, req);
    const { route, result, attempts } = await submitWithFallback(routes, req, webhookBase());
    const meta = { ...result.meta, ...(attempts.length ? { fallback_from: attempts } : {}) };
    await sb.rpc('mark_generation_submitted', { p_gen: req.generationId, p_provider: route.provider, p_provider_model: result.providerModel, p_external: result.externalId, p_meta: meta as Json });
    if (result.mode === 'sync' && result.cues) {
      await completeWithCues(userId, req, result.cues, await actualUsd(route.provider, result.credits));
    } else if (result.mode === 'sync') {
      await completeWithFiles(userId, req.generationId, req.kind, result.files.map((f) => f.bytes), await actualUsd(route.provider, result.credits));
    }
    if (route.provider === 'elevenlabs') await refreshElevenQuota(); // free; keeps the admin counter and the 80% alert current
  } catch (e) {
    const err = e as ProviderError & { attempts?: unknown };
    console.warn('[gen] submit failed', req.generationId, err.kind ?? '', err.message?.slice(0, 200));
    const outOfVoiceCredits = err instanceof ProviderError && err.provider === 'elevenlabs' && err.kind === 'no_balance';
    const outOfCredit = !outOfVoiceCredits && outOfProviderCredit(err) && (await balanceGuardOn());
    await finishFailed(req.generationId, outOfVoiceCredits ? 'Audio is taking a short break until our voice credits renew. Your credits were refunded.' : outOfCredit ? MAINTENANCE_REFUND_MESSAGE : userMessage(err, req.tool));
    await noteProviderError(req.generationId, err);
    if (outOfVoiceCredits) await markElevenExhausted(err.message).catch((x) => console.error('[quota] mark failed', (x as Error).message));
  }
}

/** The job failed because a provider is out of credit (on any route tried). */
export function outOfProviderCredit(err: unknown): boolean {
  const e = err as ProviderError & { attempts?: { kind: string }[] };
  return (e instanceof ProviderError && e.kind === 'no_balance') || !!e?.attempts?.some((a) => a.kind === 'no_balance');
}

const balanceGuardOn = () => featureOn('providers.balance_guard').catch(() => false);

/** Keep the provider's own error text (their API message, never a secret) on the row, for admins only. */
async function noteProviderError(genId: string, err: ProviderError | Error) {
  // every route tried, so the admin sees the real cause (e.g. "replicate no_balance: Insufficient credit"), not only the last line
  const tried = ((err as { attempts?: { provider: string; kind: string; error: string }[] }).attempts ?? []).map((a) => `${a.provider} ${a.kind}: ${a.error.slice(0, 160)}`);
  const own = `${err instanceof ProviderError ? `${err.provider} ${err.kind}${err.status ? ` ${err.status}` : ''}: ` : ''}${String(err.message ?? '').slice(0, 400)}`;
  const detail = tried.length ? `${own} | tried: ${tried.join(' ; ')}`.slice(0, 900) : own;
  const sb = createServiceClient();
  const { data } = await sb.from('generations').select('provider_meta').eq('id', genId).maybeSingle();
  const meta = { ...((data?.provider_meta as Record<string, unknown> | null) ?? {}), providerError: detail };
  await sb.from('generations').update({ provider_meta: meta as NonNullable<Json> }).eq('id', genId).then(undefined, () => undefined);
}

/**
 * Real cost from the credits the provider reports (ElevenLabs: `character-cost` × app_settings
 * elevenlabs.usd_per_credit, the plan's price per credit). null → finish_generation books the reserved estimate.
 */
async function actualUsd(provider: ProviderId, credits: number | undefined): Promise<number | null> {
  if (provider !== 'elevenlabs' || credits === undefined || !Number.isFinite(credits) || credits < 0) return null;
  const { data } = await createServiceClient().rpc('setting_numeric', { p_key: 'elevenlabs.usd_per_credit' });
  const perCredit = Number(data);
  return Number.isFinite(perCredit) && perCredit > 0 ? +(credits * perCredit).toFixed(6) : null;
}

/** Sound-effect failures say why, in words the user can act on (the failed card shows them). */
export const SFX_SPEECH_MESSAGE = 'The description has words the generator tries to say out loud. Describe the sound itself (for example: a short soft chime). Your credits were refunded.';
export const SFX_INPUT_MESSAGE = 'The sound generator could not use this description. Describe the sound itself in one short sentence. Your credits were refunded.';

function userMessage(e: ProviderError | Error, tool = ''): string {
  if (e instanceof ProviderError) {
    if (e.kind === 'content_refused') return 'The model’s safety filter refused this request. Your credits were refunded.';
    if (e.kind === 'invalid_input' && e.message.startsWith('sfx_speech')) return SFX_SPEECH_MESSAGE;
    if (e.kind === 'invalid_input' && tool === 'audio.sfx') return SFX_INPUT_MESSAGE;
    if (e.kind === 'invalid_input') return 'The model could not use these settings. Your credits were refunded.';
  }
  return 'The model is unavailable right now. Your credits were refunded.';
}

async function finishFailed(genId: string, message: string, status: 'failed' | 'canceled' = 'failed'): Promise<boolean> {
  const { data } = await createServiceClient().rpc('finish_generation', { p_gen: genId, p_status: status, p_outputs: [] as Json, p_error: message, p_actual_usd: 0, p_assets: [] as Json });
  return data === true;
}

/** Subtitles: save the cues (owner-only table), then finish (capture). Nothing recognised → refund. */
async function completeWithCues(userId: string, req: GenRequest, cues: Cue[], usd: number | null) {
  const sb = createServiceClient();
  if (!cues.length) {
    await finishFailed(req.generationId, 'No speech was found in this video. Your credits were refunded.');
    return;
  }
  const { data: g } = await sb.from('generations').select('inputs').eq('id', req.generationId).maybeSingle();
  const first = Array.isArray(g?.inputs) ? (g.inputs[0] as { ref?: string } | undefined) : undefined;
  const source = String(first?.ref ?? '');
  const { error } = await sb.from('subtitle_tracks').insert({
    generation_id: req.generationId, user_id: userId, source_asset_id: source.startsWith('asset:') ? source.slice(6) : null,
    language: String(req.params.language ?? 'ar'), cues: cues as unknown as Json,
  });
  if (error) {
    console.error('[gen] subtitles not saved', req.generationId, error.message);
    await finishFailed(req.generationId, 'The subtitles could not be saved. Your credits were refunded.');
    return;
  }
  await sb.rpc('finish_generation', { p_gen: req.generationId, p_status: 'succeeded', p_outputs: [] as Json, p_error: '', p_actual_usd: usd as number, p_assets: [] as Json });
  await noteFirstUse(userId); // dispute evidence (never throws)
}

/**
 * Reviewer agent (flag agent.reviewer): Claude looks at the first image of a finished text-to-image job. On a clear defect
 * it re-runs the same request once on the same generation — the user is charged once, the platform pays the second run
 * (booked against the daily spend cap first; no room → no retry). Never blocks or fails a result: any error → finish as is.
 * Returns true when the job was re-submitted (the provider's next result finishes it).
 */
async function reviewStep(userId: string, genId: string, first: Uint8Array): Promise<boolean> {
  const sb = createServiceClient();
  const { data: g } = await sb.from('generations').select('tool, prompt, negative_prompt, params, inputs, model_slug, provider_id, spend_usd').eq('id', genId).maybeSingle();
  if (!g || g.tool !== 'image.create') return false;
  const { data: prof } = await sb.from('profiles').select('role').eq('user_id', userId).maybeSingle();
  if (!(await liveOrAdmin('agent.reviewer', { id: userId, role: prof?.role ?? 'user' } as User))) return false;
  const params = { ...((g.params as Record<string, unknown> | null) ?? {}) };
  const rv = (params._rv as { first?: ReviewResult | null; retried?: boolean; second?: ReviewResult | null } | undefined) ?? {};
  const sharp = (await import('sharp')).default;
  const jpeg = new Uint8Array(await sharp(Buffer.from(first)).resize(1024, 1024, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer());
  const verdict = await reviewImage(userId, genId, g.prompt, jpeg);
  // flag reviewer.refund_on_fail: a result rejected twice is never delivered; the customer gets every credit back
  const refundOn = await featureOn('reviewer.refund_on_fail').catch(() => false);
  if (rv.retried) {
    params._rv = { ...rv, second: verdict };
    await sb.from('generations').update({ params: params as NonNullable<Json> }).eq('id', genId);
    const failedTwice = verdict !== null && !verdict.pass;
    if (reviewOutcome({ failed: failedTwice, retried: true, rerunnable: false, canPay: false, refundOn }) === 'refund') {
      await refundRejected(genId);
      return true;
    }
    return false;
  }
  const forced = params._rvt === true;
  const failed = forced || (verdict !== null && !verdict.pass);
  const inputs = Array.isArray(g.inputs) ? g.inputs : [];
  // only plain text-to-image is re-run as is (references, characters and presets rebuild their provider request)
  const rerunnable = failed && inputs.length === 0 && !params.characters && !!g.model_slug;
  if (!rerunnable) {
    params._rv = { first: verdict };
    await sb.from('generations').update({ params: params as NonNullable<Json> }).eq('id', genId);
    return false;
  }
  const extraUsd = Number(g.spend_usd) || 0;
  const provider = g.provider_id ?? 'replicate';
  const { data: room } = await sb.rpc('reserve_spend', { p_provider: provider, p_usd: extraUsd });
  if (room !== true && reviewOutcome({ failed, retried: false, rerunnable, canPay: false, refundOn }) === 'refund') {
    params._rv = { first: verdict, retried: false, capped: true };
    await sb.from('generations').update({ params: params as NonNullable<Json> }).eq('id', genId);
    await refundRejected(genId);
    return true;
  }
  if (room !== true) {
    params._rv = { first: verdict, retried: false, capped: true };
    await sb.from('generations').update({ params: params as NonNullable<Json> }).eq('id', genId);
    return false;
  }
  // keep the first image: if the re-run fails, the user still gets it (and pays once, as before)
  const keepBytes = params._wm === true ? (await applyWatermark('image', first, (() => { const x = sniff(first); return x ? { width: x.width, height: x.height } : undefined; })())).bytes : first;
  const keep = await storeFile(userId, genId, 9, keepBytes, 'image');
  params._rv = { first: verdict, retried: true, forced, extraUsd, keep };
  await sb.from('generations').update({ params: params as NonNullable<Json>, finishing_at: null, progress: 50 }).eq('id', genId);
  const clean = { ...params };
  delete clean._rv;
  delete clean._rvt;
  delete clean._tp;
  // the re-run sends what the first run sent: the background English translation when there was one
  const sent = typeof params._tp === 'string' && params._tp ? params._tp : g.prompt;
  const req: GenRequest = { generationId: genId, tool: g.tool, model: g.model_slug!, kind: 'image', prompt: sent, negativePrompt: g.negative_prompt ?? undefined, params: clean, inputs: [] };
  console.info('[reviewer] re-run', genId, verdict?.issue ?? 'forced');
  try {
    const { route, result } = await submitWithFallback(await routesFor(g.model_slug!), req, webhookBase());
    await sb.rpc('mark_generation_submitted', { p_gen: genId, p_provider: route.provider, p_provider_model: result.providerModel, p_external: result.externalId, p_meta: { ...result.meta, reviewer_rerun: true } as Json });
    if (result.mode === 'sync' && !result.cues) await completeWithFiles(userId, genId, 'image', result.files.map((f) => f.bytes), null);
    return true;
  } catch (e) {
    console.warn('[reviewer] re-run submit failed', genId, (e as Error).message?.slice(0, 160));
    // the first image was rejected: with reviewer.refund_on_fail it is not handed over
    if (refundOn) await refundRejected(genId);
    else await finishWithKept(genId);
    return true;
  }
}

/**
 * The reviewer rejected the result and there is no good one to give: the generation fails, finish_generation releases
 * the credit hold (full refund) and the customer reads why, in their language. The provider runs were really paid,
 * so they stay booked on today's spend cap (same as a blocked result).
 */
async function refundRejected(genId: string) {
  const sb = createServiceClient();
  const { data: g } = await sb.from('generations').select('params, spend_usd, spend_provider, provider_id').eq('id', genId).maybeSingle();
  const finished = await finishFailed(genId, REVIEW_REFUND_MESSAGE);
  const usd = Number(g?.spend_usd) || 0;
  if (finished && usd > 0) await sb.rpc('adjust_spend', { p_provider: g?.spend_provider ?? g?.provider_id ?? 'replicate', p_delta: usd }).then(undefined, () => undefined);
  const kept = keptOf(g?.params)?.keep;
  if (kept) await removeObjects(GEN_BUCKET, [kept.path]).then(undefined, () => undefined); // the rejected first image is not kept
  console.info('[reviewer] rejected twice, refunded', genId);
}

type Kept = { retried?: boolean; extraUsd?: number; keep?: StoredAsset };
const keptOf = (params: unknown): Kept | null => {
  const rv = params && typeof params === 'object' ? ((params as Record<string, unknown>)._rv as Kept | undefined) : undefined;
  return rv?.retried && rv.keep ? rv : null;
};

/** The reviewer's re-run failed: finish with the first image (charged once, as a normal success). */
async function finishWithKept(genId: string): Promise<boolean> {
  const sb = createServiceClient();
  const { data: g } = await sb.from('generations').select('params, provider_id, spend_usd, user_id').eq('id', genId).maybeSingle();
  const rv = keptOf(g?.params);
  if (!g || !rv?.keep) return false;
  const a = rv.keep;
  await sb.rpc('finish_generation', {
    p_gen: genId, p_status: 'succeeded', p_error: '', p_actual_usd: +((Number(g.spend_usd) || 0) + (rv.extraUsd ?? 0)).toFixed(6),
    p_outputs: [{ id: `${genId}-0`, kind: a.kind, path: a.path, mime: a.mime, width: a.width, height: a.height, durationSec: a.durationSec }] as Json,
    p_assets: [a] as unknown as Json,
  });
  if (rv.extraUsd) await sb.rpc('adjust_spend', { p_provider: g.provider_id ?? 'replicate', p_delta: -rv.extraUsd }); // already booked by reserve_spend
  await noteFirstUse(g.user_id); // dispute evidence (never throws)
  return true;
}

/**
 * A result blocked by the safety check: nothing is stored or delivered. During a reviewer re-run the first image
 * (already checked) stands; otherwise the generation fails and finish_generation releases the credit hold (refund).
 * The provider was still paid, so its cost is booked back on today's spend cap (an abuser cannot run past the cap).
 */
async function finishBlocked(genId: string) {
  if (await finishWithKept(genId)) return;
  const sb = createServiceClient();
  const { data: g } = await sb.from('generations').select('spend_usd, spend_provider, provider_id').eq('id', genId).maybeSingle();
  const finished = await finishFailed(genId, RESULT_BLOCKED_MESSAGE);
  const usd = Number(g?.spend_usd) || 0;
  if (finished && usd > 0) await sb.rpc('adjust_spend', { p_provider: g?.spend_provider ?? g?.provider_id ?? 'replicate', p_delta: usd }).then(undefined, () => undefined);
}

/** Store checked files and finish the generation (capture). Any bad output → refund instead. */
async function completeWithFiles(userId: string, genId: string, kind: MediaKind, files: Uint8Array[], actualUsd: number | null) {
  const sb = createServiceClient();
  // AUP 2.8: every image result (all tools, every output) and one frame of every video result is checked before it is
  // stored, so a blocked result is never delivered. Fail closed when the check cannot run (see safety.ts).
  if ((kind === 'image' || kind === 'video') && files.length) {
    const safety = await checkMediaSafety(userId, 'result', genId, kind, files);
    if (safety.blocked) {
      await finishBlocked(genId);
      return;
    }
    // fail closed: a result that could not be checked is not delivered; the generation fails and is refunded
    if (!safety.checked && safety.failClosed) {
      await finishFailed(genId, RESULT_UNCHECKED_MESSAGE);
      return;
    }
  }
  if (kind === 'image' && files.length) {
    try {
      if (await reviewStep(userId, genId, files[0])) return;
    } catch (e) {
      console.warn('[reviewer] step skipped', genId, (e as Error).message?.slice(0, 160));
    }
  }
  let stored: StoredAsset[];
  try {
    stored = [];
    const { data: g } = await sb.from('generations').select('params').eq('id', genId).maybeSingle();
    const wm = !!(g?.params && typeof g.params === 'object' && (g.params as Record<string, unknown>)._wm === true);
    for (let i = 0; i < files.length; i++) {
      let bytes = files[i];
      if (wm) {
        const s = sniff(bytes);
        bytes = (await applyWatermark(kind, bytes, s ? { width: s.width, height: s.height } : undefined)).bytes;
      }
      stored.push(await storeFile(userId, genId, i, bytes, kind));
    }
  } catch (e) {
    console.error('[gen] output rejected', genId, (e as Error).message);
    await finishFailed(genId, 'The result could not be saved. Your credits were refunded.');
    return;
  }
  // video posters: made once now, so History shows a picture at once and never a black box while the clip loads
  const posters = stored.some((a) => a.kind === 'video') && (await postersOn());
  const thumbs = await Promise.all(stored.map((a, i) => (posters && a.kind === 'video' ? makePoster(a.path, files[i]) : Promise.resolve(null))));
  const outputs = stored.map((a, i) => ({
    id: `${genId}-${i}`, kind: a.kind, path: a.path, mime: a.mime, width: a.width, height: a.height, durationSec: a.durationSec,
    ...(posters && a.kind === 'video' ? (thumbs[i] ? { thumbPath: thumbs[i] } : { posterTried: true }) : {}),
  }));
  // reviewer re-run: the row's real cost is both provider runs; the second was already booked against the cap
  const { data: fin } = await sb.from('generations').select('params, provider_id, spend_usd').eq('id', genId).maybeSingle();
  const rv = keptOf(fin?.params);
  const usd = rv ? +((actualUsd ?? (Number(fin?.spend_usd) || 0)) + (rv.extraUsd ?? 0)).toFixed(6) : actualUsd;
  await sb.rpc('finish_generation', {
    p_gen: genId,
    p_status: 'succeeded',
    p_outputs: outputs as Json,
    p_error: '',
    p_actual_usd: usd as number,
    p_assets: stored as unknown as Json,
  });
  if (rv?.extraUsd) await sb.rpc('adjust_spend', { p_provider: fin?.provider_id ?? 'replicate', p_delta: -rv.extraUsd });
  if (rv?.keep) await removeObjects(GEN_BUCKET, [rv.keep.path]).then(undefined, () => undefined); // the first image is no longer needed
  await noteFirstUse(userId); // dispute evidence: first use of a paid order's credits (never throws)
}

/** Apply a provider status to a generation (from a webhook or a poll). Idempotent. */
export async function applyPoll(row: GenRow, r: PollResult) {
  const sb = createServiceClient();
  if (r.status === 'queued' || r.status === 'running') {
    await sb.rpc('update_generation_progress', { p_gen: row.id, p_status: r.status, p_progress: r.progress ?? row.progress });
    return;
  }
  if (r.status === 'succeeded') {
    const { data: claimed } = await sb.rpc('claim_generation_finish', { p_gen: row.id });
    if (claimed !== true) return; // another worker is finishing it
    const kind = (getModel(row.model_slug ?? '')?.kind ?? kindOfTool(row.tool)) as MediaKind;
    try {
      const files: Uint8Array[] = [];
      for (const url of (r.outputs ?? []).slice(0, 8)) files.push(await download(url, kind));
      await completeWithFiles(row.user_id, row.id, kind, files, r.actualUsd ?? null);
    } catch (e) {
      console.error('[gen] output download failed', row.id, (e as Error).message);
      await finishFailed(row.id, 'The result could not be saved. Your credits were refunded.');
    }
    return;
  }
  if (r.status !== 'canceled' && (await finishWithKept(row.id))) return; // reviewer re-run failed → the first image stands
  await finishFailed(row.id, r.status === 'canceled' ? 'Canceled.' : `The model could not finish: ${(r.error ?? 'unknown error').slice(0, 200)}. Your credits were refunded.`, r.status === 'canceled' ? 'canceled' : 'failed');
}

async function pollProvider(row: GenRow): Promise<PollResult | null> {
  if (!row.external_id || !row.provider_id) return null;
  const meta = (row.provider_meta as Record<string, unknown>) ?? {};
  switch (row.provider_id as ProviderId) {
    case 'replicate':
      return replicate.poll(row.external_id);
    case 'fal':
      return fal.poll(meta);
    default:
      return null; // ElevenLabs is synchronous
  }
}

/** Bring one active generation up to date: timeout → refund; otherwise ask the provider. */
export async function refreshRow(row: GenRow) {
  if (row.status !== 'queued' && row.status !== 'running') return;
  if (row.deadline_at && Date.parse(row.deadline_at) < Date.now()) {
    await cancelAtProvider(row);
    await finishFailed(row.id, 'The model took too long. Your credits were refunded.');
    return;
  }
  if (row.last_polled_at && Date.now() - Date.parse(row.last_polled_at) < 15_000) return;
  try {
    const r = await pollProvider(row);
    if (r) await applyPoll(row, r);
    else if (!row.external_id && Date.now() - Date.parse(row.created_at) > 5 * 60_000) await finishFailed(row.id, 'The model is unavailable right now. Your credits were refunded.');
  } catch (e) {
    if (e instanceof ProviderError && e.fallback) await cooldown(e.provider, Math.min(e.cooldownSec, 120), `poll ${e.kind}: ${e.message}`).catch(() => undefined);
    console.warn('[gen] poll failed', row.id, (e as Error).message?.slice(0, 160));
  }
}

async function cancelAtProvider(row: GenRow) {
  try {
    if (row.provider_id === 'replicate' && row.external_id) await replicate.cancel(row.external_id);
    if (row.provider_id === 'fal') await fal.cancel((row.provider_meta as Record<string, unknown>) ?? {});
  } catch {
    /* best effort */
  }
}

/** Refresh the caller's active generations (polling fallback when a webhook is late). */
export async function refreshActiveFor(userId: string) {
  const { data } = await createServiceClient().from('generations').select('*').eq('user_id', userId).in('status', ['queued', 'running']).limit(6);
  await Promise.all((data ?? []).map((r) => refreshRow(r)));
}

/** Cron sweep: every active generation (late webhooks, timeouts). */
export async function sweepActive(limit = 50) {
  const { data } = await createServiceClient().from('generations').select('*').in('status', ['queued', 'running']).order('created_at').limit(limit);
  for (const r of data ?? []) await refreshRow(r);
  return data?.length ?? 0;
}

export async function cancelGeneration(userId: string, id: string): Promise<GenRow | null> {
  const sb = createServiceClient();
  const { data: row } = await sb.from('generations').select('*').eq('id', id).eq('user_id', userId).maybeSingle();
  if (!row) return null;
  if (row.status === 'queued' || row.status === 'running') {
    await cancelAtProvider(row);
    await finishFailed(row.id, 'Canceled.', 'canceled');
  }
  const { data: fresh } = await sb.from('generations').select('*').eq('id', id).single();
  return fresh as GenRow;
}

/** Find a generation by its provider job id (webhooks). */
export async function rowByExternal(provider: ProviderId, externalId: string): Promise<GenRow | null> {
  const { data } = await createServiceClient().from('generations').select('*').eq('provider_id', provider).eq('external_id', externalId).maybeSingle();
  return (data as GenRow) ?? null;
}

/** Topaz upscale factor that brings the short side to the target (1080p → 1080, 4K → 2160); null when already there. */
export function upscaleFactor(shortSide: number, target: string): number | null {
  const want = target === '4K' ? 2160 : target === '1080p' ? 1080 : 0;
  if (!want || !shortSide) return null;
  const f = want / shortSide;
  if (f < 1.15) return null;
  return Math.min(4, Math.round(f * 100) / 100);
}

