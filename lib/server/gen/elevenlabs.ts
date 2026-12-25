import 'server-only';
import { serverSecret } from '@/lib/env';
import { classifyHttp, ProviderError, type Completed, type GenRequest, type Route } from './types';
import { groupCues, type SttWord } from '@/lib/subtitles/cues';
import { CLONE_SAMPLE_MAX_BYTES } from '@/lib/catalog/clone';
import { dubLangCode } from '@/lib/catalog/dub';
import { dubAccent } from '@/lib/catalog/dub-voice';
import { guardDub } from './dub-guard';
import { dubViaProject, useDubProject } from './dub-project';
import { dictionaryRefused, withPronunciation } from './pronunciation';
import { hasSpeech, spokenWords, type ScribeWord } from '@/lib/catalog/sfx';

/**
 * ElevenLabs adapter: speech (Flash v2.5 / v3), sound effects, music. These calls are synchronous —
 * the audio bytes come back in the response — so the engine runs them after the HTTP reply (next/server `after`).
 * Voice clone (flag audio.clone): the user's sample becomes a temporary instant voice for this one job, speaks the
 * text, and is deleted right after (finally) — no voice is kept at ElevenLabs.
 * Dubbing (flag audio.dub): ElevenLabs fetches the video from our short-lived signed link, we poll until it is dubbed,
 * take the dubbed file and delete the dubbing project there (finally).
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
  // The 20 VINOM voices (owner-approved 2026-12-23): Voice Library voices used by id, no account slot needed
  'vn-hamdan': 'WcswLmU3iGeMrhxfWXKN', // Yousuf, Emirati narrator
  'vn-reem': 'aMmeBf0lzDYlouyfqNjh', // Maryam E, Saudi
  'vn-ziad': 'IES4nrmZdUBHByLBde0P', // Haytham, Egyptian
  'vn-hana': 'xPcC3nehhziQaOrIeAwv', // Ghozlan, Egyptian
  'vn-leen': 'rFDdsCQRZCUL8cPOWtnP', // Ghaida, Syrian
  'vn-rami': 'pIPrJAPlpTZzoh1Pzjgr', // Yazan, Syrian
  'vn-tariq': 'xvhpbk8otnNHtT3fjCpr', // Omar, MSA
  'vn-rana': 'EUojVLG1QfxaqqH4ce6s', // Razan, MSA
  'vn-bader': 'G1QUjBCuRBbLbAmYlTgl', // Abu Salem, Kuwaiti
  'vn-othman': 'M3ZGcbdKKXYQ6BDynqyp', // Mohamed Abakar, Sudanese
  'vn-marcus': 'EkK5I93UQWFDigLMpZcX', // James, American
  'vn-eleanor': 'NtS6nEHDYMQC9QczMQuq', // Katherine, British
  'vn-chloe': 'r1KmysJdVYZjJCm4mL3b', // Jessica, American
  'vn-kai': 'DYkrAHD8iwork3YSUBbs', // Tom, Australian
  'vn-nathan': 'MFZUKuGQUsGJPQjTS4wC', // Jon, American
  'vn-edward': 'j9jfwdrw7BRfcR43Qohk', // Frederick Surrey, British
  'vn-claire': 'WZlYpi1yf6zJhNWXih74', // Hope, American
  'vn-tyler': 's3TPKV1kjDlVtZbl4Ksh', // Adam, American
  'vn-isla': 'O4fnkotIypvedJqBp4yb', // Alexis Lancaster, British
  'vn-graham': 'ZthjuvLPty3kTMaNKVKb', // Peter, American
};

function key() {
  try {
    return serverSecret('ELEVENLABS_API_KEY', 'elevenlabs');
  } catch {
    throw new ProviderError('not_configured', 'elevenlabs', 'ELEVENLABS_API_KEY is not set');
  }
}

/**
 * Text to speech with our pronunciation dictionary (flag audio.pronunciation → params.pronunciation). If ElevenLabs
 * refuses the dictionary itself, the same text is spoken without it: the customer still gets their audio.
 */
async function speak(voiceId: string, route: Route, req: GenRequest): Promise<{ bytes: Uint8Array; mime: string; chars?: number; dictionary: 'off' | 'applied' | 'refused' }> {
  const path = `/text-to-speech/${voiceId}?output_format=mp3_44100_128`;
  const body = ttsBody(route, req);
  if (req.params.pronunciation !== true) return { ...(await audioCall(path, body)), dictionary: 'off' };
  try {
    return { ...(await audioCall(path, withPronunciation(body, true))), dictionary: 'applied' };
  } catch (e) {
    if (e instanceof ProviderError && dictionaryRefused(e.status ?? 0, e.message)) {
      console.warn('[gen] pronunciation dictionary refused, speaking without it:', e.message.slice(0, 160));
      return { ...(await audioCall(path, body)), dictionary: 'refused' };
    }
    throw e;
  }
}

/** Admin lab only (lib/server/ops/dub-lab.ts): one sentence through the same speech path, charged to nobody. */
export async function labSpeak(voiceKey: string, text: string, model: string, pronunciation: boolean) {
  const voiceId = VOICE_MAP[voiceKey];
  if (!voiceId) throw new ProviderError('invalid_input', 'elevenlabs', 'unknown voice');
  return speak(voiceId, { providerModel: model } as Route, { generationId: 'lab', tool: 'audio.tts', prompt: text.slice(0, 300), params: { pronunciation } } as unknown as GenRequest);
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

export async function elevenFetch(path: string, init: RequestInit): Promise<Response> {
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
    return await speak(voiceId, route, req);
  } finally {
    const del = await elevenFetch(`/voices/${voiceId}`, { method: 'DELETE' }).catch(() => null);
    if (!del?.ok) console.warn('[gen] temporary voice not deleted', req.generationId, voiceId, del?.status ?? 'network');
  }
}

const DUB_MAX_OUT = 50 * 1024 * 1024;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function elevenError(res: Response, what: string): Promise<never> {
  const text = await res.text();
  if (/quota_exceeded|insufficient|credits/i.test(text)) throw new ProviderError('no_balance', 'elevenlabs', text.slice(0, 300), res.status);
  if (/paid_plan_required|missing_permissions|not available on your subscription|unsupported|language/i.test(text) && res.status < 500) {
    throw new ProviderError('invalid_input', 'elevenlabs', `${what}: ${text.slice(0, 280)}`, res.status);
  }
  throw classifyHttp('elevenlabs', res.status, text);
}

/** Video → dubbed video in the target language. Waits for the provider (bounded), always cleans up there. */
/** dialect hints ElevenLabs refused in this process (see dubVideo) */
const ACCENT_REFUSED = new Set<string>();

export async function dubVideo(req: GenRequest, opts: { noClone?: boolean } = {}): Promise<{ bytes: Uint8Array; mime: string }> {
  if (req.params.dubKeyterms === true && useDubProject(req)) return dubViaProject(req, elevenFetch, opts);
  const src = req.inputs.find((i) => i.kind === 'video')?.url;
  const target = dubLangCode(req.params.targetLang);
  const source = dubLangCode(req.params.sourceLang ?? 'auto', true);
  if (!src || !target || !source) throw new ProviderError('invalid_input', 'elevenlabs', 'dub input');
  const form = new FormData();
  form.set('name', `vinom-${req.generationId.slice(0, 18)}`);
  form.set('source_url', src);
  form.set('source_lang', source);
  form.set('target_lang', target);
  form.set('num_speakers', '0');
  form.set('watermark', 'false');
  form.set('drop_background_audio', req.params.keepBackground === false ? 'true' : 'false');
  if (req.params.voiceGuard === true) {
    // flag audio.dub_voice_guard: clone the speaker's own voice (said, not assumed), and dub in the chosen dialect
    form.set('disable_voice_cloning', opts.noClone ? 'true' : 'false');
    const accent = dubAccent(String(req.params.targetLang ?? ''));
    if (accent && !ACCENT_REFUSED.has(accent)) form.set('target_accent', accent);
  }
  let created = await elevenFetch('/dubbing', { method: 'POST', body: form });
  const accentSent = form.get('target_accent');
  if (!created.ok && accentSent && created.status >= 400 && created.status < 500 && /unsupported_language_accent_pair/.test(await created.clone().text())) {
    // the dialect hint is experimental and its accepted values are not published: a refused pair is a validation
    // error (nothing started, nothing charged), so dub without it and remember not to send it again
    ACCENT_REFUSED.add(String(accentSent));
    console.warn('[gen] dub accent not accepted, dubbing without it:', accentSent);
    form.delete('target_accent');
    created = await elevenFetch('/dubbing', { method: 'POST', body: form });
  }
  if (!created.ok) await elevenError(created, 'dub');
  const { dubbing_id: id, expected_duration_sec: expected } = (await created.json()) as { dubbing_id?: string; expected_duration_sec?: number };
  if (!id) throw new ProviderError('unavailable', 'elevenlabs', 'no dubbing id');
  try {
    // bounded wait: 3× the provider's own estimate, at least 2 minutes, at most 12
    const until = Date.now() + Math.min(12 * 60_000, Math.max(120_000, Number(expected ?? 0) * 3000));
    for (;;) {
      await sleep(5000);
      const st = await elevenFetch(`/dubbing/${id}`, { method: 'GET' });
      if (!st.ok) await elevenError(st, 'dub status');
      const body = (await st.json()) as { status?: string; error?: string | null };
      if (body.status === 'dubbed') break;
      if (body.status === 'failed') throw new ProviderError('invalid_input', 'elevenlabs', `dub failed: ${String(body.error ?? '').slice(0, 200)}`);
      if (Date.now() > until) throw new ProviderError('invalid_input', 'elevenlabs', 'dub took too long'); // refund, but no provider cooldown (TTS keeps working)
    }
    const out = await elevenFetch(`/dubbing/${id}/audio/${target}`, { method: 'GET' });
    if (!out.ok) await elevenError(out, 'dub file');
    const declared = Number(out.headers.get('content-length') ?? 0);
    if (declared > DUB_MAX_OUT) throw new ProviderError('invalid_input', 'elevenlabs', 'dubbed file too large');
    const bytes = new Uint8Array(await out.arrayBuffer());
    if (!bytes.length || bytes.length > DUB_MAX_OUT) throw new ProviderError('invalid_input', 'elevenlabs', 'dubbed file size');
    return { bytes, mime: out.headers.get('content-type')?.split(';')[0] || 'video/mp4' };
  } finally {
    const del = await elevenFetch(`/dubbing/${id}`, { method: 'DELETE' }).catch(() => null);
    if (!del?.ok) console.warn('[gen] dubbing project not deleted', req.generationId, id, del?.status ?? 'network');
  }
}

export async function run(route: Route, req: GenRequest): Promise<Completed> {
  if (req.tool === 'edit.subtitles') return transcribe(route, req);
  if (req.tool === 'audio.dub') {
    const seconds = Number(req.params.duration) || undefined;
    if (req.params.voiceGuard === true) {
      const { file, meta } = await guardDub(req, (o) => dubVideo(req, o), elevenFetch, VOICE_MAP);
      return { mode: 'sync', externalId: `el_${req.generationId}`, providerModel: route.providerModel, meta: { seconds, voice: meta }, files: [file] };
    }
    const f = await dubVideo(req);
    return { mode: 'sync', externalId: `el_${req.generationId}`, providerModel: route.providerModel, meta: { seconds }, files: [f] };
  }
  const p = req.params;
  const files: { bytes: Uint8Array; mime: string }[] = [];
  let chars = 0;
  let credits = 0;
  let reported = true; // every call must report its cost, or we keep the estimate
  let retries = 0; // sound effects remade because Scribe heard words
  let unchecked = 0; // sound effects Scribe could not check (delivered: the English description already forbids speech)
  const count = (r: { chars?: number }) => {
    if (r.chars === undefined) reported = false;
    else credits += r.chars;
  };
  if (req.tool === 'audio.tts') {
    const voiceId = VOICE_MAP[String(p.voice ?? '')] ?? VOICE_MAP.noura;
    const r = await speak(voiceId, route, req);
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
    const guard = p.speechGuard === true; // flag audio.sfx_guard: the engine already turned the words into an English sound description
    const once = () =>
      audioCall('/sound-generation?output_format=mp3_44100_128', {
        text: req.prompt,
        duration_seconds: clamp(Number(p.duration ?? 5), 0.5, 22),
        prompt_influence: 0.4,
      });
    for (let i = 0; i < n; i++) {
      let r = await once();
      count(r);
      if (guard) {
        // Scribe listens: spoken words → make it again once (our cost, not the user's); twice → refund with a clear message
        let heard = await speechIn(r.bytes);
        if (heard) count(heard);
        if (heard?.speech) {
          retries += 1;
          console.warn('[sfx] speech heard, retrying', req.generationId, heard.words.slice(0, 6).join(' '));
          r = await once();
          count(r);
          heard = await speechIn(r.bytes);
          if (heard) count(heard);
          if (heard?.speech) throw new ProviderError('invalid_input', 'elevenlabs', `sfx_speech: ${heard.words.slice(0, 8).join(' ')}`.slice(0, 200));
        }
        if (!heard) unchecked += 1;
      }
      files.push(r);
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
  const sfx = req.tool === 'audio.sfx' && p.speechGuard === true ? { sfxText: req.prompt.slice(0, 400), sfxSource: p.sfxSource, speechRetries: retries, speechUnchecked: unchecked || undefined } : {};
  return { mode: 'sync', externalId: `el_${req.generationId}`, providerModel: route.providerModel, meta: { characters: chars || undefined, credits: used, ...sfx }, files, credits: used };
}

/**
 * Speech to text on our own bytes (Scribe, about 1 credit for a few seconds). Audio events ("[door creaking]")
 * are not speech; see hasSpeech. null when the check itself fails: the caller delivers rather than refunds.
 */
export async function speechIn(bytes: Uint8Array): Promise<{ speech: boolean; words: string[]; chars?: number } | null> {
  try {
    const form = new FormData();
    form.set('model_id', 'scribe_v2');
    form.set('tag_audio_events', 'true');
    form.set('file', new Blob([bytes as BlobPart], { type: 'audio/mpeg' }), 'sfx.mp3');
    const res = await fetch(`${API}/speech-to-text`, { method: 'POST', headers: { 'xi-api-key': key() }, body: form, signal: AbortSignal.timeout(30_000), cache: 'no-store' });
    if (!res.ok) {
      console.warn('[sfx] speech check failed', res.status, (await res.text()).slice(0, 160));
      return null;
    }
    const body = (await res.json()) as { words?: ScribeWord[] };
    const words = Array.isArray(body.words) ? body.words : [];
    const cost = Number(res.headers.get('character-cost') ?? NaN);
    return { speech: hasSpeech(words), words: spokenWords(words), chars: Number.isFinite(cost) ? cost : undefined };
  } catch (e) {
    console.warn('[sfx] speech check failed', (e as Error).message?.slice(0, 160));
    return null;
  }
}
