import 'server-only';
import { serverSecret } from '@/lib/env';
import { classifyHttp, ProviderError, type Completed, type GenRequest, type Route } from './types';
import { groupCues, type SttWord } from '@/lib/subtitles/cues';
import { CLONE_SAMPLE_MAX_BYTES } from '@/lib/catalog/clone';

/**
 * ElevenLabs adapter: speech (Flash v2.5 / v3), sound effects, music. These calls are synchronous —
 * the audio bytes come back in the response — so the engine runs them after the HTTP reply (next/server `after`).
 * Voice clone (flag audio.clone): the user's sample becomes a temporary instant voice for this one job, speaks the
 * text, and is deleted right after (finally) — no voice is kept at ElevenLabs. Dubbing stays closed.
 */
const API = 'https://api.elevenlabs.io/v1';
const TIMEOUT_MS = 110_000;

/** VINOM voice → ElevenLabs premade voice (multilingual: they speak Arabic and English). */
export const VOICE_MAP: Record<string, string> = {
  noura: 'EXAVITQu4vr4xnSDxMaL', // Sarah
  saeed: 'JBFqnCBsd6RMkjVDRZzb', // George
  layla: 'FGY2WhTYpPnrIDTdsKH5', // Laura
  karim: 'TX3LPaxmHKxFdv7VPQZv', // Liam
  mona: 'cgSgspJ2msm6clMCkdW9', // Jessica
  hassan: 'bIHbv24MWmeRgasZH58o', // Will
  faisal: 'onwK4e9ZLuTAKqWW03F9', // Daniel
  huda: 'Xb7hH8MSUJpSbSDYk0k2', // Alice
  yasmine: 'XrExE9yKIg1WjnnlVkGX', // Matilda
  ava: 'pFZP5JQG7iQjIQuC4Bku', // Lily
  leo: 'nPczCjzI2devNBz1zQrb', // Brian
  maya: '9BWtsMINqrJLrRacOk9x', // Aria
  theo: 'IKne3meq5aSn9XLyUdCD', // Charlie
};

function key() {
  try {
    return serverSecret('ELEVENLABS_API_KEY', 'elevenlabs');
  } catch {
    throw new ProviderError('not_configured', 'elevenlabs', 'ELEVENLABS_API_KEY is not set');
  }
}

async function audioCall(path: string, body: unknown): Promise<{ bytes: Uint8Array; mime: string; chars?: number }> {
  let res: Response;
  try {
    res = await fetch(`${API}${path}`, {
      method: 'POST',
      headers: { 'xi-api-key': key(), 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: 'no-store',
    });
  } catch (e) {
    if (e instanceof ProviderError) throw e;
    throw new ProviderError('unavailable', 'elevenlabs', `network: ${(e as Error).message}`);
  }
  if (!res.ok) {
    const text = await res.text();
    // ElevenLabs reports an empty quota as 401 "quota_exceeded"; a plan that lacks a feature as 403 / "paid_plan_required"
    if (/quota_exceeded|insufficient|credits/i.test(text)) throw new ProviderError('no_balance', 'elevenlabs', text.slice(0, 300), res.status);
    if (/paid_plan_required|plan|not available on your subscription/i.test(text) && res.status < 500) throw new ProviderError('invalid_input', 'elevenlabs', `plan: ${text.slice(0, 280)}`, res.status);
    throw classifyHttp('elevenlabs', res.status, text);
  }
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (!bytes.length) throw new ProviderError('unavailable', 'elevenlabs', 'empty audio');
  const chars = Number(res.headers.get('character-cost') ?? res.headers.get('x-character-count') ?? NaN);
  return { bytes, mime: res.headers.get('content-type')?.split(';')[0] || 'audio/mpeg', chars: Number.isFinite(chars) ? chars : undefined };
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function ttsBody(route: Route, req: GenRequest) {
  const p = req.params;
  const stability01 = clamp(Number(p.stability ?? 50) / 100, 0, 1);
  const v3 = route.providerModel === 'eleven_v3';
  const lang = String(p.language ?? '');
  return {
    text: req.prompt,
    model_id: route.providerModel,
    ...(!v3 && lang ? { language_code: lang.startsWith('ar') ? 'ar' : 'en' } : {}),
    voice_settings: {
      // v3 accepts only 0 (creative), 0.5 (natural), 1 (robust)
      stability: v3 ? [0, 0.5, 1].reduce((a, b) => (Math.abs(b - stability01) < Math.abs(a - stability01) ? b : a)) : stability01,
      similarity_boost: 0.75,
      speed: clamp(Number(p.speed ?? 1), 0.7, 1.2),
    },
  };
}

/**
 * Speech to text (Scribe) for subtitles. ElevenLabs fetches the video itself from our short-lived signed link
 * (`cloud_storage_url`), so nothing large passes through this server. Word timings → readable cues.
 */
export async function transcribe(route: Route, req: GenRequest): Promise<Completed> {
  const src = req.inputs[0]?.url;
  if (!src) throw new ProviderError('invalid_input', 'elevenlabs', 'no input');
  const lang = String(req.params.language ?? 'ar');
  const form = new FormData();
  form.set('model_id', route.providerModel);
  form.set('cloud_storage_url', src);
  form.set('timestamps_granularity', 'word');
  form.set('tag_audio_events', 'false');
  if (lang !== 'auto') form.set('language_code', lang === 'ar' ? 'ara' : 'eng');
  let res: Response;
  try {
    res = await fetch(`${API}/speech-to-text`, { method: 'POST', headers: { 'xi-api-key': key() }, body: form, signal: AbortSignal.timeout(TIMEOUT_MS), cache: 'no-store' });
  } catch (e) {
    if (e instanceof ProviderError) throw e;
    throw new ProviderError('unavailable', 'elevenlabs', `network: ${(e as Error).message}`);
  }
  if (!res.ok) {
    const text = await res.text();
    if (/quota_exceeded|insufficient|credits/i.test(text)) throw new ProviderError('no_balance', 'elevenlabs', text.slice(0, 300), res.status);
    throw classifyHttp('elevenlabs', res.status, text);
  }
  const body = (await res.json()) as { words?: SttWord[]; language_code?: string };
  const cues = groupCues(Array.isArray(body.words) ? body.words : []);
  const credits = Number(res.headers.get('character-cost') ?? NaN);
  return {
    mode: 'sync', externalId: `el_${req.generationId}`, providerModel: route.providerModel,
    meta: { language: body.language_code, cues: cues.length }, files: [], cues,
    credits: Number.isFinite(credits) ? credits : undefined,
  };
}

async function elevenFetch(path: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(`${API}${path}`, { ...init, headers: { 'xi-api-key': key(), ...(init.headers ?? {}) }, signal: AbortSignal.timeout(TIMEOUT_MS), cache: 'no-store' });
  } catch (e) {
    if (e instanceof ProviderError) throw e;
    throw new ProviderError('unavailable', 'elevenlabs', `network: ${(e as Error).message}`);
  }
}

/** Our own short-lived signed link → bytes (size-capped). The sample is the caller's own library file. */
async function fetchSample(url: string): Promise<Blob> {
  let res: Response;
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(60_000), cache: 'no-store' });
  } catch (e) {
    throw new ProviderError('invalid_input', 'elevenlabs', `sample: ${(e as Error).message}`);
  }
  if (!res.ok) throw new ProviderError('invalid_input', 'elevenlabs', `sample ${res.status}`);
  const buf = await res.arrayBuffer();
  if (!buf.byteLength || buf.byteLength > CLONE_SAMPLE_MAX_BYTES) throw new ProviderError('invalid_input', 'elevenlabs', 'sample size');
  return new Blob([buf], { type: res.headers.get('content-type')?.split(';')[0] || 'audio/mpeg' });
}

/** Instant voice from the sample → speak the text → delete the voice (always, even when speaking fails). */
export async function cloneAndSpeak(route: Route, req: GenRequest) {
  const src = req.inputs.find((i) => i.kind === 'audio')?.url;
  if (!src) throw new ProviderError('invalid_input', 'elevenlabs', 'no voice sample');
  const form = new FormData();
  form.set('name', `vinom-${req.generationId.slice(0, 18)}`);
  form.set('description', 'Temporary VINOM voice for one job (owner consent recorded); deleted after use.');
  form.set('remove_background_noise', 'false');
  form.append('files', await fetchSample(src), 'sample');
  const add = await elevenFetch('/voices/add', { method: 'POST', body: form });
  if (!add.ok) {
    const text = await add.text();
    if (/quota_exceeded|insufficient|credits/i.test(text)) throw new ProviderError('no_balance', 'elevenlabs', text.slice(0, 300), add.status);
    if (/paid_plan_required|can_not_use_instant_voice_cloning|missing_permissions|not available on your subscription/i.test(text) && add.status < 500) {
      throw new ProviderError('invalid_input', 'elevenlabs', `clone: ${text.slice(0, 280)}`, add.status);
    }
    throw classifyHttp('elevenlabs', add.status, text);
  }
  const { voice_id: voiceId } = (await add.json()) as { voice_id?: string };
  if (!voiceId) throw new ProviderError('unavailable', 'elevenlabs', 'no voice id');
  try {
    return await audioCall(`/text-to-speech/${voiceId}?output_format=mp3_44100_128`, ttsBody(route, req));
  } finally {
    const del = await elevenFetch(`/voices/${voiceId}`, { method: 'DELETE' }).catch(() => null);
    if (!del?.ok) console.warn('[gen] temporary voice not deleted', req.generationId, voiceId, del?.status ?? 'network');
  }
}

export async function run(route: Route, req: GenRequest): Promise<Completed> {
  if (req.tool === 'edit.subtitles') return transcribe(route, req);
  const p = req.params;
  const files: { bytes: Uint8Array; mime: string }[] = [];
  let chars = 0;
  let credits = 0;
  let reported = true; // every call must report its cost, or we keep the estimate
  const count = (r: { chars?: number }) => {
    if (r.chars === undefined) reported = false;
    else credits += r.chars;
  };
  if (req.tool === 'audio.tts') {
    const voiceId = VOICE_MAP[String(p.voice ?? '')] ?? VOICE_MAP.noura;
    const r = await audioCall(`/text-to-speech/${voiceId}?output_format=mp3_44100_128`, ttsBody(route, req));
    files.push(r);
    count(r);
    chars += r.chars ?? req.prompt.length;
  } else if (req.tool === 'audio.clone') {
    const r = await cloneAndSpeak(route, req);
    files.push(r);
    count(r);
    chars += r.chars ?? req.prompt.length;
  } else if (req.tool === 'audio.sfx') {
    const n = clamp(Number(p.variations ?? 1), 1, 4);
    for (let i = 0; i < n; i++) {
      const r = await audioCall('/sound-generation?output_format=mp3_44100_128', {
        text: req.prompt,
        duration_seconds: clamp(Number(p.duration ?? 5), 0.5, 22),
        prompt_influence: 0.4,
      });
      files.push(r);
      count(r);
    }
  } else if (req.tool === 'audio.music') {
    const extra = [p.genre, p.mood].filter((x) => typeof x === 'string' && x).join(', ');
    const r = await audioCall('/music?output_format=mp3_44100_128', {
      prompt: extra ? `${req.prompt}\nStyle: ${extra}` : req.prompt,
      music_length_ms: clamp(Number(p.duration ?? 30), 10, 180) * 1000,
      force_instrumental: p.instrumental !== false,
    });
    files.push(r);
    count(r);
  } else {
    throw new ProviderError('invalid_input', 'elevenlabs', `unsupported tool ${req.tool}`);
  }
  const used = reported && files.length ? credits : undefined;
  return { mode: 'sync', externalId: `el_${req.generationId}`, providerModel: route.providerModel, meta: { characters: chars || undefined, credits: used }, files, credits: used };
}
