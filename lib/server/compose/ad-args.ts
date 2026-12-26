/**
 * Product-ad compose: the ffmpeg arguments, as pure functions (tested without running ffmpeg).
 *
 * Each shot becomes one segment of identical encoding (so the segments join without re-encoding):
 *   trim → 30 fps → fit to the target frame → slow 5% push-in → light white flash at the cut.
 * Then the end card (2.8 s, fades in), the join, and the music (trimmed to length, 1 s fade at the end).
 *
 * Works on ffmpeg 4.1 (the bundled binary) and newer: the push-in uses `perspective` with per-frame
 * corners (sub-pixel, no jitter) because `scale` only reads time per frame from ffmpeg 5 on.
 */
export type AdAspect = '9:16' | '1:1' | '16:9';
export const AD_ASPECTS: readonly AdAspect[] = ['9:16', '1:1', '16:9'];
export const FPS = 30;
export const END_CARD_SEC = 2.8;
export const FLASH_SEC = 0.16;
export const ZOOM = 0.05;
export const SHOT_MIN = 1.0;
export const SHOT_MAX = 6.0;

/** 1080 on the short side; even numbers for H.264. */
export function frameSize(aspect: AdAspect, short = 1080): { w: number; h: number } {
  if (aspect === '9:16') return { w: short, h: Math.round((short * 16) / 9 / 2) * 2 };
  if (aspect === '16:9') return { w: Math.round((short * 16) / 9 / 2) * 2, h: short };
  return { w: short, h: short };
}

/**
 * How a source fits the frame: crop to fill when the shapes are close, otherwise the whole picture
 * over a blurred, darker copy of itself (a 9:16 product shot cropped to 16:9 would lose the product).
 */
export function fitMode(srcW: number, srcH: number, aspect: AdAspect): 'cover' | 'blur' {
  const { w, h } = frameSize(aspect);
  const r = Math.abs(Math.log(srcW / srcH / (w / h)));
  return r < Math.log(1.35) ? 'cover' : 'blur';
}

const f3 = (n: number) => Number(n.toFixed(3)).toString();

/** The filter that fits `[in]` into W×H and labels it `[fit]`. */
export function fitFilter(input: string, w: number, h: number, mode: 'cover' | 'blur'): string {
  if (mode === 'cover') return `[${input}]scale=${w}:${h}:force_original_aspect_ratio=increase:flags=bicubic,crop=${w}:${h},setsar=1[fit]`;
  return [
    `[${input}]split=2[bgsrc][fgsrc]`,
    `[bgsrc]scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},boxblur=luma_radius=40:luma_power=2,eq=brightness=-0.12:saturation=1.1[bg]`,
    `[fgsrc]scale=${w}:${h}:force_original_aspect_ratio=decrease:flags=bicubic[fg]`,
    `[bg][fg]overlay=(W-w)/2:(H-h)/2,setsar=1[fit]`,
  ].join(';');
}

/** Sub-pixel push-in from 100% to 100+ZOOM% over `frames`. */
export function pushIn(frames: number, zoom = ZOOM): string {
  const z = `(1+${zoom}*min(in\\,${frames})/${frames})`;
  const l = `(W-W/${z})/2`;
  const t = `(H-H/${z})/2`;
  return `perspective=x0='${l}':y0='${t}':x1='W-${l}':y1='${t}':x2='${l}':y2='H-${t}':x3='W-${l}':y3='H-${t}':interpolation=cubic:eval=frame`;
}

export interface EncodeOpts {
  /** constant quality; lower is better (18 is visually lossless for most footage) */
  crf?: number;
  /** small hosts cap memory per process: few threads keep x264 well under it */
  threads?: number;
  preset?: string;
  maxrateK?: number;
}

/** Same settings for every segment, so they join with `-c copy`. */
export function videoEncode(o: EncodeOpts = {}): string[] {
  const maxrate = o.maxrateK ?? 10_000;
  return [
    '-c:v', 'libx264', '-preset', o.preset ?? 'medium', '-crf', String(o.crf ?? 18), '-threads', String(o.threads ?? 2),
    '-x264-params', 'rc-lookahead=20',
    '-maxrate', `${maxrate}k`, '-bufsize', `${maxrate * 2}k`,
    '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-r', String(FPS), '-g', String(FPS * 2),
    '-video_track_timescale', String(FPS * 1000), '-an',
  ];
}

export interface ShotSeg {
  file: string;
  from: number;
  to: number;
  srcW: number;
  srcH: number;
  /** the first shot fades in from black; the others open with the white flash */
  first?: boolean;
}

/** Seconds of a shot after trimming, clamped to sane bounds. */
export function shotLength(from: number, to: number): number {
  return Math.min(SHOT_MAX, Math.max(SHOT_MIN, Number((to - from).toFixed(3))));
}

export function shotArgs(s: ShotSeg, aspect: AdAspect, out: string, watermark?: string, enc?: EncodeOpts): string[] {
  const { w, h } = frameSize(aspect);
  const len = shotLength(s.from, s.to);
  const frames = Math.round(len * FPS);
  const open = s.first ? `fade=t=in:st=0:d=0.25:color=black` : `fade=t=in:st=0:d=${FLASH_SEC}:color=white`;
  const parts = [
    `[0:v]trim=start=${f3(Math.max(0, s.from))}:duration=${f3(len)},setpts=PTS-STARTPTS,fps=${FPS}[t]`,
    fitFilter('t', w, h, fitMode(s.srcW, s.srcH, aspect)),
    `[fit]${pushIn(frames)},${open}${watermark ? '[pre]' : ',format=yuv420p[v]'}`,
  ];
  if (watermark) parts.push(...watermarkFilter(w, h));
  return [
    '-y', '-hide_banner', '-loglevel', 'error', '-filter_threads', String(enc?.threads ?? 2),
    '-threads', String(enc?.threads ?? 2), '-i', s.file, ...(watermark ? ['-i', watermark] : []),
    '-filter_complex', parts.join(';'), '-map', '[v]', '-frames:v', String(frames), ...videoEncode(enc), out,
  ];
}

/** Bottom corner mark (the free plan): input #1 is the PNG, already at its final width. */
function watermarkFilter(w: number, h: number): string[] {
  const margin = Math.round(Math.min(w, h) * 0.03);
  return [`[pre][1:v]overlay=W-w-${margin}:H-h-${margin},format=yuv420p[v]`];
}

export function endCardArgs(image: string, srcW: number, srcH: number, aspect: AdAspect, out: string, watermark?: string, enc?: EncodeOpts): string[] {
  const { w, h } = frameSize(aspect);
  const frames = Math.round(END_CARD_SEC * FPS);
  const parts = [
    `[0:v]fps=${FPS}[t]`,
    fitFilter('t', w, h, fitMode(srcW, srcH, aspect)),
    `[fit]fade=t=in:st=0:d=0.6:color=black${watermark ? '[pre]' : ',format=yuv420p[v]'}`,
  ];
  if (watermark) parts.push(...watermarkFilter(w, h));
  return [
    '-y', '-hide_banner', '-loglevel', 'error', '-filter_threads', String(enc?.threads ?? 2),
    '-loop', '1', '-framerate', String(FPS), '-t', f3(END_CARD_SEC), '-i', image, ...(watermark ? ['-i', watermark] : []),
    '-filter_complex', parts.join(';'), '-map', '[v]', '-frames:v', String(frames), ...videoEncode(enc), out,
  ];
}

/** Total length in seconds of shots + end card (what the music is cut to). */
export function totalLength(shots: { from: number; to: number }[], endCard: boolean): number {
  const frames = shots.reduce((n, s) => n + Math.round(shotLength(s.from, s.to) * FPS), 0) + (endCard ? Math.round(END_CARD_SEC * FPS) : 0);
  return frames / FPS;
}

/** Join the segments (no re-encode) and add the music: trimmed, 50 ms fade in, 1 s fade out. Silent track when none. */
export function finalArgs(concatList: string, music: string | null, total: number, out: string): string[] {
  const fadeAt = Math.max(0, total - 1);
  const audioIn = music ? ['-i', music] : ['-f', 'lavfi', '-t', f3(total), '-i', 'anullsrc=channel_layout=stereo:sample_rate=48000'];
  const af = music
    ? `[1:a]atrim=0:${f3(total)},asetpts=PTS-STARTPTS,afade=t=in:st=0:d=0.05,afade=t=out:st=${f3(fadeAt)}:d=1,aresample=48000[a]`
    : `[1:a]anull[a]`;
  return [
    '-y', '-hide_banner', '-loglevel', 'error',
    '-f', 'concat', '-safe', '0', '-i', concatList, ...audioIn,
    '-filter_complex', af, '-map', '0:v', '-map', '[a]',
    '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ac', '2', '-t', f3(total), '-movflags', '+faststart', out,
  ];
}

/** concat demuxer list; paths are ours (temp dir), quoted for the demuxer. */
export function concatList(files: string[]): string {
  return files.map((f) => `file '${f.replace(/'/g, `'\\''`)}'`).join('\n') + '\n';
}
