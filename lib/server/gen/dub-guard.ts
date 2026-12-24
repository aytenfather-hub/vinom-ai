import 'server-only';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runFfmpeg } from '@/lib/server/compose/ffmpeg';
import { pickDubVoice } from '@/lib/catalog/dub-voice';
import { MIN_VOICED_SEC, type VoiceGender } from '@/lib/catalog/voice-pitch';
import { readVoice, type VoiceReading } from './voice-gender';
import { ProviderError, type GenRequest } from './types';

/**
 * Dubbing voice guard (flag audio.dub_voice_guard). The provider clones the speaker's own voice; this checks that the
 * dub really kept the speaker's gender, by pitch, before the customer gets it:
 *  1. read the speaker's voice in the source video;
 *  2. dub with the voice cloned (as before);   if the provider refuses the clone (clip too short…), dub without it;
 *  3. read the dub's voice: same gender → deliver it as it is;
 *  4. otherwise (or when the clone was refused) re-voice the dub with OUR library voice of the speaker's gender,
 *     approximate age and the target dialect (speech-to-speech keeps the dubbed words and timing), keep the
 *     background when the customer asked for it, and check the gender once more. Still wrong → fail and refund,
 *     never a wrong voice delivered.
 * The extra provider calls are our cost: the customer's price is the quote, unchanged.
 */
export type DubFile = { bytes: Uint8Array; mime: string };
export type DubOnce = (opts: { noClone: boolean }) => Promise<DubFile>;
export type Eleven = (path: string, init: RequestInit) => Promise<Response>;

export type DubVoiceMeta = {
  source: VoiceReading;
  result?: VoiceReading;
  final?: VoiceReading;
  action: 'kept' | 'library' | 'unchecked';
  cloneRefused?: boolean;
  voice?: string;
  background?: 'kept' | 'dropped' | 'none';
};

const SRC_MAX = 100 * 1024 * 1024;
const CLONE_REFUSAL = /clon|voice[_ ]?(limit|slot)|too short|not enough (audio|speech)|speaker/i;

async function fetchBytes(url: string): Promise<Uint8Array> {
  const res = await fetch(url, { signal: AbortSignal.timeout(120_000), cache: 'no-store' });
  if (!res.ok) throw new ProviderError('invalid_input', 'elevenlabs', `dub source ${res.status}`);
  const buf = new Uint8Array(await res.arrayBuffer());
  if (!buf.length || buf.length > SRC_MAX) throw new ProviderError('invalid_input', 'elevenlabs', 'dub source size');
  return buf;
}

/** The decision, pure: deliver the dub as it is, or re-voice it with a library voice of this gender. */
/** the least pitch change that can be a change of gender (measured: our male and female voices sit ≥ 22 Hz apart at the line, 60+ Hz typically) */
export const MIN_SWAP_HZ = 35;

export function voiceDecision(source: VoiceReading, result: VoiceReading, cloneRefused: boolean): { action: 'kept' | 'library' | 'unchecked'; gender?: VoiceGender } {
  const want = source.gender;
  if (cloneRefused) {
    const g = want ?? result.gender;
    return g ? { action: 'library', gender: g } : { action: 'unchecked' };
  }
  if (!want) {
    // the speaker sits in the 170–180 Hz band: judge only a dub whose pitch jumped far from it (a clone keeps the pitch)
    if (source.f0 && result.f0 && result.gender && source.voicedSec >= MIN_VOICED_SEC && Math.abs(result.f0 - source.f0) >= 45) {
      const g: VoiceGender = source.f0 < 175 ? 'male' : 'female';
      if (g !== result.gender) return { action: 'library', gender: g };
    }
    return { action: 'unchecked' }; // too little clear speech to judge: the cloned voice stands
  }
  if (result.gender && result.gender !== want) {
    // a real swap moves the voice far (man ~120 Hz → woman ~210 Hz); a clone that only drifts across the line (an
    // energetic man read 151 Hz, his dub 181 Hz) is the same voice: keep it rather than replace a right result
    if (source.f0 && result.f0 && Math.abs(result.f0 - source.f0) < MIN_SWAP_HZ) return { action: 'kept' };
    return { action: 'library', gender: want };
  }
  return { action: result.gender ? 'kept' : 'unchecked' };
}

/** `forceLibrary` is for the admin dub lab only: it runs the library-voice path even when the clone was right. */
export async function guardDub(req: GenRequest, dubOnce: DubOnce, eleven: Eleven, voiceIds: Record<string, string>, opts: { forceLibrary?: boolean } = {}): Promise<{ file: DubFile; meta: DubVoiceMeta }> {
  const src = req.inputs.find((i) => i.kind === 'video')?.url;
  if (!src) throw new ProviderError('invalid_input', 'elevenlabs', 'dub input');
  const source = await readVoice(await fetchBytes(src)).catch(() => ({ f0: null, voicedSec: 0, gender: null }) as VoiceReading);

  let cloneRefused = false;
  let file: DubFile;
  try {
    file = await dubOnce({ noClone: false });
  } catch (e) {
    if (!(e instanceof ProviderError) || e.kind === 'no_balance' || !CLONE_REFUSAL.test(e.message)) throw e;
    cloneRefused = true;
    file = await dubOnce({ noClone: true });
  }
  const result = await readVoice(file.bytes).catch(() => ({ f0: null, voicedSec: 0, gender: null }) as VoiceReading);
  let d = voiceDecision(source, result, cloneRefused);
  if (opts.forceLibrary && d.action !== 'library' && (source.gender ?? result.gender)) d = { action: 'library', gender: (source.gender ?? result.gender)! };
  if (d.action !== 'library' || !d.gender) return { file, meta: { source, result, action: d.action, ...(cloneRefused ? { cloneRefused } : {}) } };

  const target = String(req.params.targetLang ?? '');
  const voice = pickDubVoice(target, d.gender, source.gender === d.gender ? source.f0 : null);
  const voiceId = voiceIds[voice];
  if (!voiceId) throw new ProviderError('unavailable', 'elevenlabs', `no voice id for ${voice}`);
  const keepBg = req.params.keepBackground !== false;
  const { bytes, background } = await revoice(file.bytes, voiceId, keepBg, eleven);
  const final = await readVoice(bytes).catch(() => ({ f0: null, voicedSec: 0, gender: null }) as VoiceReading);
  if (final.gender !== d.gender) {
    console.warn('[gen] dub voice still wrong after the library voice', req.generationId, voice, final);
    throw new ProviderError('invalid_input', 'elevenlabs', 'dub voice check failed'); // refund: never deliver the wrong voice
  }
  return { file: { bytes, mime: 'video/mp4' }, meta: { source, result, final, action: 'library', voice, background, ...(cloneRefused ? { cloneRefused } : {}) } };
}

// ---------- re-voicing (speech-to-speech) with the background kept ----------

const SR = 44100;

async function elevenAudio(eleven: Eleven, path: string, form: FormData, what: string): Promise<Uint8Array> {
  const res = await eleven(path, { method: 'POST', body: form });
  if (!res.ok) {
    const text = await res.text();
    if (/quota_exceeded|insufficient|credits/i.test(text)) throw new ProviderError('no_balance', 'elevenlabs', text.slice(0, 300), res.status);
    throw new ProviderError(res.status >= 500 ? 'unavailable' : 'invalid_input', 'elevenlabs', `${what} ${res.status}: ${text.slice(0, 200)}`, res.status);
  }
  const out = new Uint8Array(await res.arrayBuffer());
  if (!out.length) throw new ProviderError('unavailable', 'elevenlabs', `${what}: empty`);
  return out;
}

async function decodeF32(file: string): Promise<Float32Array> {
  const out = `${file}.f32`;
  await runFfmpeg(['-hide_banner', '-loglevel', 'error', '-y', '-threads', '2', '-i', file, '-vn', '-ac', '1', '-ar', String(SR), '-f', 'f32le', out], 120_000);
  const b = await readFile(out);
  return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength - (b.byteLength % 4)));
}

/** Lag (samples) that best aligns b to a: a[i] ≈ b[i - lag]. Coarse on a decimated window, then refined. */
export function bestLag(a: Float32Array, b: Float32Array, maxLag = Math.round(0.25 * SR)): number {
  const dec = 4;
  const start = Math.min(a.length, b.length) > SR * 4 ? SR : 0;
  const len = Math.min(SR * 4, Math.min(a.length, b.length) - start - maxLag);
  if (len <= dec * 32) return 0;
  const env = (x: Float32Array) => {
    const o = new Float32Array(Math.floor(x.length / dec));
    for (let i = 0; i < o.length; i++) {
      let s = 0;
      for (let j = 0; j < dec; j++) s += x[i * dec + j];
      o[i] = s / dec;
    }
    return o;
  };
  const da = env(a);
  const db = env(b);
  const s0 = Math.floor(start / dec);
  const n = Math.floor(len / dec);
  const ml = Math.floor(maxLag / dec);
  let best = 0;
  let bestC = -Infinity;
  for (let k = -ml; k <= ml; k++) {
    let c = 0;
    for (let i = s0; i < s0 + n; i++) {
      const j = i - k;
      if (j >= 0 && j < db.length) c += da[i] * db[j];
    }
    if (c > bestC) { bestC = c; best = k * dec; }
  }
  let fine = best;
  bestC = -Infinity;
  for (let k = best - dec; k <= best + dec; k++) {
    let c = 0;
    for (let i = start; i < start + len; i++) {
      const j = i - k;
      if (j >= 0 && j < b.length) c += a[i] * b[j];
    }
    if (c > bestC) { bestC = c; fine = k; }
  }
  return fine;
}

const shifted = (b: Float32Array, lag: number, n: number) => {
  const o = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const j = i - lag;
    if (j >= 0 && j < b.length) o[i] = b[j];
  }
  return o;
};
const dot = (a: Float32Array, b: Float32Array) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
};

/**
 * Background = the dub's mix minus its isolated voice (aligned, least-squares gain). Kept only when the voice really
 * cancels (≥ 8 dB less energy where the voice was); otherwise it would carry the old voice, so it is dropped.
 */
export function backgroundOf(mix: Float32Array, voice: Float32Array): { bg: Float32Array | null; voice: Float32Array; gain: number } {
  const n = mix.length;
  const v = shifted(voice, bestLag(mix, voice), n);
  const vv = dot(v, v);
  const g = vv > 0 ? dot(mix, v) / vv : 0;
  const bg = new Float32Array(n);
  let eMix = 0;
  let eBg = 0;
  for (let i = 0; i < n; i++) {
    bg[i] = mix[i] - g * v[i];
    if (Math.abs(v[i]) > 0.02) { eMix += mix[i] * mix[i]; eBg += bg[i] * bg[i]; }
  }
  const cancelDb = eBg > 0 ? 10 * Math.log10(eMix / eBg) : 99;
  return { bg: cancelDb >= 8 ? bg : null, voice: v, gain: g };
}

async function revoice(dubbed: Uint8Array, voiceId: string, keepBg: boolean, eleven: Eleven): Promise<{ bytes: Uint8Array; background: 'kept' | 'dropped' | 'none' }> {
  const dir = await mkdtemp(join(tmpdir(), 'vinom-dub-'));
  try {
    const video = join(dir, 'dub.mp4');
    const wav = join(dir, 'dub.wav');
    await writeFile(video, dubbed);
    await runFfmpeg(['-hide_banner', '-loglevel', 'error', '-y', '-threads', '2', '-i', video, '-vn', '-ac', '1', '-ar', String(SR), wav], 120_000);
    const mix = await decodeF32(wav);

    // the dubbed voice on its own (the background stays out of the voice change)
    let voiceSrc: Uint8Array = await readFile(wav);
    let bg: Float32Array | null = null;
    if (keepBg) {
      const iso = new FormData();
      iso.append('audio', new Blob([voiceSrc as BlobPart], { type: 'audio/wav' }), 'dub.wav');
      const isolated = await elevenAudio(eleven, '/audio-isolation', iso, 'isolation');
      const isoFile = join(dir, 'iso.audio');
      await writeFile(isoFile, isolated);
      const split = backgroundOf(mix, await decodeF32(isoFile));
      bg = split.bg;
      voiceSrc = isolated;
    }
    const sts = new FormData();
    sts.append('audio', new Blob([voiceSrc as BlobPart], { type: keepBg ? 'audio/mpeg' : 'audio/wav' }), keepBg ? 'voice.mp3' : 'voice.wav');
    sts.set('model_id', 'eleven_multilingual_sts_v2');
    sts.set('remove_background_noise', keepBg ? 'false' : 'true');
    const spoken = await elevenAudio(eleven, `/speech-to-speech/${voiceId}?output_format=mp3_44100_128`, sts, 'voice change');
    const spokenFile = join(dir, 'new.mp3');
    await writeFile(spokenFile, spoken);
    let voice = await decodeF32(spokenFile);

    const n = mix.length;
    const out = new Float32Array(n);
    if (bg) {
      voice = shifted(voice, bestLag(mix, voice), n);
      for (let i = 0; i < n; i++) out[i] = bg[i] + voice[i];
    } else {
      for (let i = 0; i < n && i < voice.length; i++) out[i] = voice[i];
    }
    let peak = 0;
    for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(out[i]));
    if (peak > 0.98) for (let i = 0; i < n; i++) out[i] *= 0.98 / peak;
    const raw = join(dir, 'out.f32');
    await writeFile(raw, Buffer.from(out.buffer));
    const final = join(dir, 'final.mp4');
    await runFfmpeg(['-hide_banner', '-loglevel', 'error', '-y', '-threads', '2', '-i', video, '-f', 'f32le', '-ar', String(SR), '-ac', '1', '-i', raw,
      '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k', '-shortest', '-movflags', '+faststart', final], 180_000);
    return { bytes: new Uint8Array(await readFile(final)), background: keepBg ? (bg ? 'kept' : 'dropped') : 'none' };
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}
