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
import { fitFilter, fitMode, FPS, type AdAspect, type EncodeOpts } from './ad-args';

export type FilmAspect = '16:9' | '9:16' | '21:9';
export const FILM_MAX_SEC = 60;
export const SCENE_FADE_SEC = 0.4;
export const TITLE_SEC = 3;
export const END_SEC = 2.5;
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

export interface FilmSeg {
  file: string;
  sec: number;
  srcW: number;
  srcH: number;
  audio: boolean;
  fadeIn?: boolean;
  fadeOut?: boolean;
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
  const parts = [
    `[0:v]trim=duration=${f3(len)},setpts=PTS-STARTPTS,fps=${FPS}[t]`,
    fitFilter('t', frame.w, frame.h, fitMode(s.srcW, s.srcH, nearAspect(frame))),
    `[fit]${[...fades, 'format=yuv420p'].join(',')}[v]`,
    s.audio
      ? `[0:a]atrim=0:${f3(len)},asetpts=PTS-STARTPTS,aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,apad${afades.length ? ',' + afades.join(',') : ''}[a]`
      : `[1:a]anull[a]`,
  ];
  return [
    '-y', '-hide_banner', '-loglevel', 'error', '-filter_threads', String(enc?.threads ?? 2), '-threads', String(enc?.threads ?? 2),
    '-i', s.file, ...(s.audio ? [] : silence(len)),
    '-filter_complex', parts.join(';'), '-map', '[v]', '-map', '[a]',
    '-frames:v', String(Math.round(len * FPS)), '-t', f3(len), ...encode(enc), out,
  ];
}

/** A card: the PNG is already the full frame (black, text centred), drawn by our code. */
export function filmCardArgs(png: string, frame: { w: number; h: number }, sec: number, out: string, enc?: EncodeOpts): string[] {
  const frames = Math.round(sec * FPS);
  const v = `[0:v]scale=${frame.w}:${frame.h},setsar=1,fps=${FPS},fade=t=in:st=0:d=0.5:color=black,fade=t=out:st=${f3(sec - 0.5)}:d=0.5:color=black,format=yuv420p[v]`;
  return [
    '-y', '-hide_banner', '-loglevel', 'error', '-threads', String(enc?.threads ?? 2),
    '-loop', '1', '-framerate', String(FPS), '-t', f3(sec), '-i', png, ...silence(sec),
    '-filter_complex', `${v};[1:a]anull[a]`, '-map', '[v]', '-map', '[a]',
    '-frames:v', String(frames), '-t', f3(sec), ...encode(enc), out,
  ];
}

/** Join without re-encoding the picture; the sound is re-encoded once so the joins have no clicks. */
export function filmFinalArgs(list: string, out: string): string[] {
  return [
    '-y', '-hide_banner', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list,
    '-map', '0:v', '-map', '0:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2',
    '-movflags', '+faststart', out,
  ];
}

/** Black stretches of a file (ffmpeg's blackdetect, written to the log). */
export function blackArgs(file: string): string[] {
  return ['-hide_banner', '-nostats', '-i', file, '-vf', 'blackdetect=d=0.4:pix_th=0.05', '-an', '-f', 'null', '-'];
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
