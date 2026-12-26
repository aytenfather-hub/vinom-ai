/**
 * Film phase 2, part 2 (flag film.audio): the film's sound — one music bed, a narrator line per scene, the levels,
 * and the narrator's words on screen. Pure and shared by the page and the server, so that:
 *  - the request the page sends to /api/generations is built by the same function as the price it shows
 *    (shown = charged: the engine prices that exact request with quote());
 *  - the page and the join agree on where each line plays and whether it fits.
 * Tested in tests/unit/film-audio.test.ts.
 */
import { ttsChars } from '@/config/pricing';

export const FILM_AUDIO_FLAG = 'film.audio';

export interface FilmAudioLine { text: string; genId?: string | null }
export interface FilmAudioLevels { shots: number; music: number; voice: number }
export interface FilmAudio {
  /** one instrumental bed for the whole film (audio.music); genId = the latest one made */
  music?: { prompt: string; genId?: string | null } | null;
  /** the narrator: a VINOM voice, its quality, and one line per scene (by scene id) */
  voice?: string;
  voiceModel?: NarrationModel;
  lines?: Record<string, FilmAudioLine>;
  /** 0–100 each: the shots' own sound, the music, the narrator */
  levels?: FilmAudioLevels;
  /** the narrator's words drawn on screen by our code (never by a model) */
  subtitles?: boolean;
}

export const NARRATION_MODELS = ['eleven-v3', 'eleven-flash-v2-5'] as const;
export type NarrationModel = (typeof NARRATION_MODELS)[number];
export const DEFAULT_LEVELS: FilmAudioLevels = { shots: 70, music: 40, voice: 100 };
export const DEFAULT_VOICE = { ar: 'vn-tariq', en: 'vn-edward' } as const;
/** ElevenLabs music is made between 10 s and 3 min */
export const MUSIC_MIN_SEC = 10;
export const MUSIC_MAX_SEC = 180;
/** a narrator line, at most (the line is for one scene) */
export const LINE_MAX_CHARS = 400;
/** the narrator starts this long after the scene does (after its fade) */
export const LINE_LEAD_SEC = 0.4;
/** the least silence between two lines */
export const LINE_GAP_SEC = 0.3;

export const levelsOf = (a?: FilmAudio | null): FilmAudioLevels => ({ ...DEFAULT_LEVELS, ...(a?.levels ?? {}) });
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** The music is made as long as the whole film (title and end card included), in whole seconds. */
export const musicSeconds = (filmSec: number) => clamp(Math.ceil(filmSec), MUSIC_MIN_SEC, MUSIC_MAX_SEC);

export interface GenRequest { tool: 'audio.music' | 'audio.tts'; prompt: string; params: Record<string, unknown>; projectId?: string }

/** The music request, exactly as sent and as priced. */
export function musicRequest(prompt: string, filmSec: number, projectId?: string): GenRequest {
  return { tool: 'audio.music', prompt: prompt.trim(), params: { model: 'eleven-music', duration: musicSeconds(filmSec), instrumental: true }, projectId };
}

/** One narrator line, exactly as sent and as priced (chars counted the way the engine bills them). */
export function lineRequest(text: string, voice: string, model: NarrationModel, lang: 'ar' | 'en', projectId?: string): GenRequest {
  const prompt = text.trim();
  return { tool: 'audio.tts', prompt, params: { model, voice, language: lang, chars: Math.max(1, ttsChars(prompt)) }, projectId };
}

/** The params to price: the same object the engine charges for (it recounts chars from the text the same way). */
export const priceParams = (r: GenRequest) => r.params;

// ------------------------------------------------------------------ how long a line will be

/** speaking speed for an estimate before the line is made (a measured line uses its real length) */
const CHARS_PER_SEC = { ar: 12.5, en: 14.5 } as const;
export const speechSeconds = (text: string, lang: 'ar' | 'en') => {
  const n = text.trim().length;
  return n ? Number((n / CHARS_PER_SEC[lang] + 0.3).toFixed(1)) : 0;
};

/**
 * Does the line fit its scene? ok · tight (fills it: it may run a little into the next scene) · long (clearly too
 * long: the page will not make it, so nobody pays for a line that cannot be used).
 */
export function lineFit(sec: number, sceneSec: number): 'ok' | 'tight' | 'long' {
  const room = sceneSec - LINE_LEAD_SEC;
  if (sec <= room - 0.3) return 'ok';
  if (sec <= room + 1.5) return 'tight';
  return 'long';
}

// ------------------------------------------------------------------ where lines play in the joined film

/**
 * Place each line on the film's clock: at its scene's start (plus a short lead), never over the line before it.
 * A line may run into the next scene; it must end before the film does. Returns the failing scene otherwise.
 */
export function placeLines(lines: { scene: number; label: string; sec: number }[], sceneStart: number[], filmEnd: number):
  { ok: true; placed: { scene: number; at: number; end: number }[] } | { ok: false; label: string } {
  const placed: { scene: number; at: number; end: number }[] = [];
  let prevEnd = 0;
  for (const l of [...lines].sort((a, b) => a.scene - b.scene)) {
    const at = Math.max((sceneStart[l.scene] ?? 0) + LINE_LEAD_SEC, prevEnd + (placed.length ? LINE_GAP_SEC : 0));
    const end = at + l.sec;
    if (end > filmEnd + 0.05) return { ok: false, label: l.label };
    placed.push({ scene: l.scene, at: Number(at.toFixed(3)), end: Number(end.toFixed(3)) });
    prevEnd = end;
  }
  return { ok: true, placed };
}

// ------------------------------------------------------------------ the words on screen

/** Split a line into short pieces for the screen (whole words, at most `max` characters), timed by their length. */
export function subtitleChunks(text: string, at: number, end: number, max = 42): { text: string; from: number; to: number }[] {
  const words = text.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  if (!words.length || end <= at) return [];
  const chunks: string[] = [];
  let cur = '';
  for (const w of words) {
    if (cur && (cur + ' ' + w).length > max) { chunks.push(cur); cur = w; } else cur = cur ? `${cur} ${w}` : w;
  }
  if (cur) chunks.push(cur);
  const total = chunks.reduce((n, c) => n + c.length, 0);
  let t = at;
  return chunks.map((c, i) => {
    const to = i === chunks.length - 1 ? end : t + ((end - at) * c.length) / total;
    const out = { text: c, from: Number(t.toFixed(3)), to: Number(to.toFixed(3)) };
    t = to;
    return out;
  });
}

/** The pieces of the film's clock that fall inside one segment, in that segment's own time. */
export function inSegment(chunks: { text: string; from: number; to: number }[], segStart: number, segLen: number) {
  const segEnd = segStart + segLen;
  return chunks
    .filter((c) => c.to > segStart + 0.04 && c.from < segEnd - 0.04)
    .map((c) => ({ text: c.text, from: Number(Math.max(0, c.from - segStart).toFixed(3)), to: Number(Math.min(segLen, c.to - segStart).toFixed(3)) }));
}

// ------------------------------------------------------------------ a music idea from the film itself

const MOOD_WORDS: Record<string, string> = {
  calm: 'calm, gentle', warm: 'warm, hopeful', tense: 'tense, suspenseful', dark: 'dark, brooding', epic: 'epic, soaring',
  romantic: 'romantic, tender', playful: 'playful, light', sad: 'melancholic, soft', mysterious: 'mysterious, atmospheric', joyful: 'joyful, bright',
};
/** A starting idea for the music (the person can change it): instrumental, cinematic, the film's mood. */
export function musicIdea(director?: { mood?: string | null; genre?: string | null } | null): string {
  const mood = (director?.mood && MOOD_WORDS[director.mood]) || 'warm, cinematic';
  const genre = director?.genre ? `, ${director.genre.replace(/[_-]+/g, ' ')} film score` : ', short film score';
  return `Instrumental ${mood}${genre}, soft strings and piano, gentle build, no vocals`;
}

/**
 * Why a music or narrator start was refused, as a key under film.sound.errors (sound words only: never the film
 * page's video advice). Every one of these is refused before any charge.
 */
export type SoundErrorKey = 'unavailable' | 'busy' | 'rateLimited' | 'spendCap' | 'credits' | 'session' | 'offline' | 'network' | 'invalid' | 'notOpen' | 'generic';
export function soundErrorKey(e: { code?: string | null; status?: number } | null, online = true): SoundErrorKey {
  if (!e) return online ? 'network' : 'offline';
  if (e.status === 401 || e.code === 'unauthorized') return 'session';
  switch (e.code) {
    case 'model_maintenance': case 'provider_unavailable': case 'audio_unavailable': case 'capacity_reached':
    case 'generation_paused': case 'model_unavailable': return 'unavailable';
    case 'concurrency_limit': return 'busy';
    case 'rate_limited': return 'rateLimited';
    case 'user_spend_cap': return 'spendCap';
    case 'insufficient_credits': return 'credits';
    case 'invalid_params': case 'invalid_input': case 'invalid_body': case 'prompt_required': return 'invalid';
    case 'coming_soon': case 'film_locked': case 'not_found': return 'notOpen';
    default: return (e.status ?? 0) >= 500 ? 'unavailable' : 'generic';
  }
}
