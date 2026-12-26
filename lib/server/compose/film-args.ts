/**
 * Film render (flag film.edit): the ffmpeg arguments and the automatic checks, as pure functions (tested without
 * running ffmpeg). Works on the bundled ffmpeg 4.1.
 *
 * Every piece (title card, each shot, end card) becomes one segment with identical encoding (H.264 + AAC 48 kHz
 * stereo), so the segments join without re-encoding the picture:
 *   shot  → 30 fps → fit to the film frame → fade from/to black only at scene edges (joined shots stay hard cuts,
 *           a fade there would make the joined frame look broken) → its own sound, or silence when it has none;
 *   card  → a full-frame PNG drawn by our code (text is never made by a model) held for a few seconds, fading in/out.
 * Nothing here charges credits: the shots were paid as their own generations.
 */
import { FILM_END_SEC, FILM_TITLE_SEC } from '@/lib/film-audio';
import { fitFilter, fitMode, FPS, type AdAspect, type EncodeOpts } from './ad-args';

export type FilmAspect = '16:9' | '9:16' | '21:9';
export const FILM_MAX_SEC = 60;
export const SCENE_FADE_SEC = 0.4;
// the card lengths live with the page's sums (the music is sized to the film with them)
export const TITLE_SEC = FILM_TITLE_SEC;
export const END_SEC = FILM_END_SEC;
export const SEG_MAX_SEC = 15;
/** a shot this black (share of its length) is a failed generation, not a night scene */
export const BLACK_SHOT_RATIO = 0.9;
/** the joined film may differ from the sum of its parts by at most this much */
export const LENGTH_TOLERANCE_SEC = 0.6;

const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);
const f3 = (n: number) => Number(n.toFixed(3)).toString();

/** The film frame: the short side follows the sharpest shot (a 480p draft is not blown up to 1080p), at most 1080. */
export function filmFrame(aspect: FilmAspect, sources: { w: number; h: number }[]): { w: number; h: number } {
  const best = Math.max(360, ...sources.map((s) => Math.min(s.w, s.h)).filter((n) => n > 0));
  const short = even(Math.min(1080, best));
  if (aspect === '9:16') return { w: short, h: even((short * 16) / 9) };
  if (aspect === '21:9') return { w: even((short * 21) / 9), h: short };
  return { w: even((short * 16) / 9), h: short };
}

/** fitMode() thinks in ad aspects; the film frame is passed through as the closest one. */
const nearAspect = (f: { w: number; h: number }): AdAspect => (f.w > f.h * 1.2 ? '16:9' : f.h > f.w * 1.2 ? '9:16' : '1:1');

export function segLength(sec: number): number {
  return Math.min(SEG_MAX_SEC, Math.max(0.5, Number(sec.toFixed(3))));
}

function encode(o: EncodeOpts = {}): string[] {
  const maxrate = o.maxrateK ?? 8_000;
  return [
    '-c:v', 'libx264', '-preset', o.preset ?? 'veryfast', '-crf', String(o.crf ?? 19), '-threads', String(o.threads ?? 2),
    '-maxrate', `${maxrate}k`, '-bufsize', `${maxrate * 2}k`,
    '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-r', String(FPS), '-g', String(FPS * 2),
    '-video_track_timescale', String(FPS * 1000),
    '-c:a', 'aac', '-b:a', '160k', '-ar', '48000', '-ac', '2',
  ];
}

const silence = (sec: number) => ['-f', 'lavfi', '-t', f3(sec), '-i', 'anullsrc=channel_layout=stereo:sample_rate=48000'];
/**
 * Every input gets its own thread cap: without one, ffmpeg opens each decoder with one thread per core (up to 16).
 * A shared host caps the threads per account, so a shot with three subtitle images failed there with
 * «Error while opening decoder … Resource temporarily unavailable» (staging, Dec 2026). The filter graph is capped too
 * (-filter_complex_threads; -filter_threads covers simple graphs only).
 */
const input = (file: string, threads = 1) => ['-threads', String(threads), '-i', file];

export interface FilmSeg {
  file: string;
  sec: number;
  srcW: number;
  srcH: number;
  audio: boolean;
  fadeIn?: boolean;
  fadeOut?: boolean;
  /** film.audio: the narrator's words, as PNGs drawn by our code, shown between `from` and `to` (segment time) */
  subs?: { png: string; from: number; to: number }[];
}

export function filmShotArgs(s: FilmSeg, frame: { w: number; h: number }, out: string, enc?: EncodeOpts): string[] {
  const len = segLength(s.sec);
  const fades = [
    s.fadeIn ? `fade=t=in:st=0:d=${SCENE_FADE_SEC}:color=black` : null,
    s.fadeOut ? `fade=t=out:st=${f3(Math.max(0, len - SCENE_FADE_SEC))}:d=${SCENE_FADE_SEC}:color=black` : null,
  ].filter(Boolean);
  const afades = [
    s.fadeIn ? `afade=t=in:st=0:d=${SCENE_FADE_SEC}` : null,
    s.fadeOut ? `afade=t=out:st=${f3(Math.max(0, len - SCENE_FADE_SEC))}:d=${SCENE_FADE_SEC}` : null,
  ].filter(Boolean);
  // subtitles sit on the picture before the fades, so a fade takes them with it; each PNG is one input after the sound
  const subs = s.subs ?? [];
  const first = s.audio ? 1 : 2;
  const overlays = subs.map((c, i) => `[${i === 0 ? 'fit' : `o${i - 1}`}][${first + i}:v]overlay=x=(W-w)/2:y=H-h-${Math.round(frame.h * 0.07)}:enable='between(t,${f3(c.from)},${f3(c.to)})'[o${i}]`);
  const pic = subs.length ? `o${subs.length - 1}` : 'fit';
  const parts = [
    `[0:v]trim=duration=${f3(len)},setpts=PTS-STARTPTS,fps=${FPS}[t]`,
    fitFilter('t', frame.w, frame.h, fitMode(s.srcW, s.srcH, nearAspect(frame))),
    ...overlays,
    `[${pic}]${[...fades, 'format=yuv420p'].join(',')}[v]`,
    s.audio
      ? `[0:a]atrim=0:${f3(len)},asetpts=PTS-STARTPTS,aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,apad${afades.length ? ',' + afades.join(',') : ''}[a]`
      : `[1:a]anull[a]`,
  ];
  return [
    '-y', '-hide_banner', '-loglevel', 'error', '-filter_threads', String(enc?.threads ?? 2), '-filter_complex_threads', String(enc?.threads ?? 2),
    ...input(s.file, enc?.threads ?? 2), ...(s.audio ? [] : silence(len)), ...subs.flatMap((c) => input(c.png)),
    '-filter_complex', parts.join(';'), '-map', '[v]', '-map', '[a]',
    '-frames:v', String(Math.round(len * FPS)), '-t', f3(len), ...encode(enc), out,
  ];
}

/** A card: the PNG is already the full frame (black, text centred), drawn by our code. */
export function filmCardArgs(png: string, frame: { w: number; h: number }, sec: number, out: string, enc?: EncodeOpts): string[] {
  const frames = Math.round(sec * FPS);
  const v = `[0:v]scale=${frame.w}:${frame.h},setsar=1,fps=${FPS},fade=t=in:st=0:d=0.5:color=black,fade=t=out:st=${f3(sec - 0.5)}:d=0.5:color=black,format=yuv420p[v]`;
  return [
    '-y', '-hide_banner', '-loglevel', 'error', '-filter_complex_threads', String(enc?.threads ?? 2),
    '-loop', '1', '-framerate', String(FPS), '-t', f3(sec), ...input(png), ...silence(sec),
    '-filter_complex', `${v};[1:a]anull[a]`, '-map', '[v]', '-map', '[a]',
    '-frames:v', String(frames), '-t', f3(sec), ...encode(enc), out,
  ];
}

/** Join without re-encoding the picture; the sound is re-encoded once so the joins have no clicks. */
export function filmFinalArgs(list: string, out: string): string[] {
  return [
    '-y', '-hide_banner', '-loglevel', 'error', '-f', 'concat', '-safe', '0', ...input(list),
    '-map', '0:v', '-map', '0:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2',
    '-movflags', '+faststart', out,
  ];
}

/** Black stretches of a file (ffmpeg's blackdetect, written to the log). */
export function blackArgs(file: string): string[] {
  return ['-hide_banner', '-nostats', ...input(file), '-filter_threads', '1', '-vf', 'blackdetect=d=0.4:pix_th=0.05', '-an', '-f', 'null', '-'];
}

export function parseBlack(log: string): { start: number; end: number; dur: number }[] {
  const out: { start: number; end: number; dur: number }[] = [];
  const re = /black_start:\s*([\d.]+)\s+black_end:\s*([\d.]+)\s+black_duration:\s*([\d.]+)/g;
  for (let m = re.exec(log); m; m = re.exec(log)) out.push({ start: Number(m[1]), end: Number(m[2]), dur: Number(m[3]) });
  return out;
}

export const blackShare = (runs: { dur: number }[], sec: number) => (sec > 0 ? Math.min(1, runs.reduce((n, r) => n + r.dur, 0) / sec) : 0);

/** One part of the plan: what goes into the film, in order, with its length. */
export type Piece = { kind: 'title' | 'end'; sec: number } | { kind: 'shot'; label: string; sec: number };

export function planLength(pieces: Piece[]): number {
  return Number(pieces.reduce((n, p) => n + Math.round(segLength(p.sec) * FPS), 0) / FPS);
}

/**
 * The checks before the customer gets the file. Any problem stops the render with a clear reason (no charge either
 * way: the render is free).
 */
export function filmProblems(input: {
  pieces: Piece[];
  made: number;
  probed: { sec: number; w: number; h: number; audio: boolean };
  frame: { w: number; h: number };
  bytes: number;
  maxBytes: number;
}): string[] {
  const p: string[] = [];
  if (input.made !== input.pieces.length) p.push('missing_piece');
  const want = planLength(input.pieces);
  if (!input.probed.sec || Math.abs(input.probed.sec - want) > LENGTH_TOLERANCE_SEC) p.push('wrong_length');
  if (input.probed.w !== input.frame.w || input.probed.h !== input.frame.h) p.push('wrong_size');
  if (!input.probed.audio) p.push('no_audio_track');
  if (input.bytes > input.maxBytes) p.push('too_large');
  return p;
}

/** Where scene fades go: the first shot of a scene fades in, the last fades out (joined shots inside stay cuts). */
export function sceneFades(sceneSizes: number[], on: boolean): { fadeIn: boolean; fadeOut: boolean }[] {
  const out: { fadeIn: boolean; fadeOut: boolean }[] = [];
  for (const n of sceneSizes) for (let i = 0; i < n; i++) out.push({ fadeIn: on && i === 0, fadeOut: on && i === n - 1 });
  return out;
}

/** Pango markup is XML: the customer's text is escaped before it is drawn. */
export function escapeMarkup(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/** Title text: one line of plain text, no control characters, at most 60 characters. */
export function cleanCardText(s: string | null | undefined): string {
  // eslint-disable-next-line no-control-regex
  return (s ?? '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
}

// ------------------------------------------------------------------ film.audio: the sound mix

export interface FilmMix {
  /** the joined film (picture + the shots' own sound) */
  film: string;
  sec: number;
  music?: { file: string } | null;
  lines: { file: string; at: number }[];
  /** film.sfx: one sound effect per shot, from the shot's start, cut to the shot's length */
  sfx?: { file: string; at: number; len: number }[];
  /** 0–100 each */
  levels: { shots: number; music: number; voice: number; sfx?: number };
}
const gain = (v: number) => f3(Math.max(0, Math.min(100, v)) / 100);
const fmt = 'aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo';

/** loudnorm's first pass, read from its JSON report: what the second pass needs to land on −16 LUFS exactly */
export interface LoudMeasure { i: number; tp: number; lra: number; thresh: number; offset: number }
export function parseLoudnormJson(log: string): LoudMeasure | null {
  const m = /\{[^{}]*"input_i"[^{}]*\}/.exec(log);
  if (!m) return null;
  try {
    const j = JSON.parse(m[0]) as Record<string, string>;
    const out = { i: Number(j.input_i), tp: Number(j.input_tp), lra: Number(j.input_lra), thresh: Number(j.input_thresh), offset: Number(j.target_offset) };
    return Object.values(out).every(Number.isFinite) ? out : null;
  } catch { return null; }
}
const LOUD = 'I=-16:TP=-1.5:LRA=11';

/**
 * One pass over the sound only (the picture is copied): the shots' sound + the music (looped to the film's length,
 * faded in and out) + the sound effects at their shots + the narrator lines at their places. Under the narrator
 * everything else (shots, music, effects) is ducked (sidechaincompress), then the whole film is brought to −16 LUFS
 * (loudnorm), the level of online video.
 * Loudness in two passes: `measure` runs the same graph to a null output and reports what loudnorm heard; the real pass
 * is then given those numbers (linear), which lands within ±1 of −16 (one pass alone came out at −18.3 on staging).
 * ffmpeg 4.1 has no amix normalize=0: every input is padded to the film's length, so the 1/n amix scale is fixed
 * and undone by volume=n.
 */
export function filmMixArgs(m: FilmMix, out: string, loud?: { measure: true } | { measured: LoudMeasure }): string[] {
  const T = f3(m.sec);
  const inputs: string[] = input(m.film);
  const f: string[] = [`[0:a]${fmt},apad,atrim=0:${T},volume=${gain(m.levels.shots)}[base]`];
  const bed: string[] = ['[base]'];
  let n = 1;
  if (m.music) {
    inputs.push('-stream_loop', '-1', ...input(m.music.file));
    f.push(`[${n}:a]${fmt},atrim=0:${T},asetpts=PTS-STARTPTS,afade=t=in:st=0:d=1.5,afade=t=out:st=${f3(Math.max(0, m.sec - 2.5))}:d=2.5,apad,atrim=0:${T},volume=${gain(m.levels.music)}[mus]`);
    bed.push('[mus]');
    n++;
  }
  for (const s of m.sfx ?? []) {
    inputs.push(...input(s.file));
    const ms = Math.max(0, Math.round(s.at * 1000));
    const len = Math.max(0.3, s.len);
    // the effect stays inside its shot: cut to the shot's length with a short fade, then placed at the shot's start
    f.push(`[${n}:a]${fmt},atrim=0:${f3(len)},asetpts=PTS-STARTPTS,afade=t=out:st=${f3(Math.max(0, len - 0.3))}:d=0.3,adelay=${ms}|${ms},apad,atrim=0:${T},volume=${gain(m.levels.sfx ?? 80)}[x${n}]`);
    bed.push(`[x${n}]`);
    n++;
  }
  f.push(bed.length > 1 ? `${bed.join('')}amix=inputs=${bed.length}:duration=first:dropout_transition=0,volume=${bed.length}[bed]` : '[base]anull[bed]');
  const loudF = loud && 'measure' in loud ? `loudnorm=${LOUD}:print_format=json`
    : loud && 'measured' in loud ? `loudnorm=${LOUD}:measured_I=${loud.measured.i}:measured_TP=${loud.measured.tp}:measured_LRA=${loud.measured.lra}:measured_thresh=${loud.measured.thresh}:offset=${loud.measured.offset}:linear=true`
    : `loudnorm=${LOUD}`;
  const tail = `${loudF},${fmt}`;
  if (m.lines.length) {
    const tags: string[] = [];
    for (const l of m.lines) {
      inputs.push(...input(l.file));
      const ms = Math.max(0, Math.round(l.at * 1000));
      f.push(`[${n}:a]${fmt},adelay=${ms}|${ms},apad,atrim=0:${T},volume=${gain(m.levels.voice)}[v${n}]`);
      tags.push(`[v${n}]`);
      n++;
    }
    f.push(tags.length > 1 ? `${tags.join('')}amix=inputs=${tags.length}:duration=first:dropout_transition=0,volume=${tags.length}[voice]` : `${tags[0]}anull[voice]`);
    f.push('[voice]asplit=2[vkey][vout]');
    f.push('[bed][vkey]sidechaincompress=threshold=0.02:ratio=6:attack=15:release=350[duck]');
    f.push(`[duck][vout]amix=inputs=2:duration=first:dropout_transition=0,volume=2,${tail}[a]`);
  } else f.push(`[bed]${tail}[a]`);
  if (loud && 'measure' in loud) {
    // loudnorm writes its report at the info level; nothing is written to disk
    return ['-y', '-hide_banner', '-nostats', '-loglevel', 'info', '-filter_complex_threads', '1', ...inputs,
      '-filter_complex', f.join(';'), '-map', '[a]', '-t', T, '-f', 'null', '-'];
  }
  return [
    '-y', '-hide_banner', '-loglevel', 'error', '-filter_complex_threads', '1', ...inputs,
    '-filter_complex', f.join(';'), '-map', '0:v', '-map', '[a]',
    '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2', '-t', T, '-movflags', '+faststart', out,
  ];
}

/** Measure the film's loudness (EBU R128) for the automatic check. */
export function loudnessArgs(file: string): string[] {
  return ['-hide_banner', '-nostats', ...input(file), '-vn', '-af', 'ebur128', '-f', 'null', '-'];
}
/** The integrated loudness from the ebur128 summary (null when missing). */
export function parseLoudness(log: string): number | null {
  const m = /Integrated loudness:\s*I:\s*(-?[\d.]+)\s*LUFS/.exec(log);
  return m ? Number(m[1]) : null;
}
/** online video is mixed to about −16 LUFS; more than 3 dB away is a problem worth stopping for */
export const LOUDNESS_TARGET = -16;
export const LOUDNESS_TOLERANCE = 3;
