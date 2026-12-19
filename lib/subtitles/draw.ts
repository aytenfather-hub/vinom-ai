import { cueAt, type Cue } from './cues';

/** How subtitles look (sizes are % of the video height, so preview and export match at any size). */
export type SubStyle = { font: string; size: number; color: string; box: boolean; y: number; bold: boolean };
/** A text layer on top of the video, shown between start and end (seconds). x / y are % of the frame (centre of the text). */
export type TextLayer = { id: string; text: string; font: string; size: number; color: string; x: number; y: number; start: number; end: number; bold: boolean };

export const defaultSubStyle: SubStyle = { font: 'Cairo', size: 5.5, color: '#ffffff', box: true, y: 86, bold: true };

/** Output frame: the video's own shape, or a social size (the video fills it, cropped at the centre). */
export type Frame = 'original' | '9:16' | '1:1' | '16:9';
export const FRAMES: Frame[] = ['original', '9:16', '1:1', '16:9'];
const RATIO: Record<Exclude<Frame, 'original'>, number> = { '9:16': 9 / 16, '1:1': 1, '16:9': 16 / 9 };

/** Width / height of a frame (or of the video itself for 'original'). */
export function frameRatio(frame: Frame, vw: number, vh: number): number {
  return frame === 'original' ? vw / Math.max(1, vh) : RATIO[frame];
}

/** Output size in pixels: the long side at most `maxLong` (and never above the video's own long side), both sides even. */
export function frameSize(frame: Frame, vw: number, vh: number, maxLong = 1920): { w: number; h: number } {
  const r = frameRatio(frame, vw, vh);
  const long = Math.min(maxLong, Math.max(vw, vh));
  const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);
  return r >= 1 ? { w: even(long), h: even(long / r) } : { w: even(long * r), h: even(long) };
}

/** The part of the video (sx, sy, sw, sh) that fills a w×h frame, centred — like CSS object-fit: cover. */
export function coverRect(vw: number, vh: number, w: number, h: number): { sx: number; sy: number; sw: number; sh: number } {
  const target = w / h;
  if (vw / vh > target) { const sw = vh * target; return { sx: (vw - sw) / 2, sy: 0, sw, sh: vh }; }
  const sh = vw / target;
  return { sx: 0, sy: (vh - sh) / 2, sw: vw, sh };
}

const RTL = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/;

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (line && ctx.measureText(next).width > maxW) { lines.push(line); line = w; } else line = next;
  }
  if (line) lines.push(line);
  return lines.slice(0, 3);
}

function drawText(ctx: CanvasRenderingContext2D, w: number, h: number, o: { text: string; font: string; size: number; color: string; x: number; y: number; bold: boolean; box: boolean }) {
  const px = Math.max(10, Math.round((o.size / 100) * h));
  ctx.font = `${o.bold ? 700 : 400} ${px}px '${o.font}', 'Cairo', sans-serif`;
  ctx.direction = RTL.test(o.text) ? 'rtl' : 'ltr';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const lines = wrap(ctx, o.text, w * 0.88);
  const lh = px * 1.3;
  const cx = (o.x / 100) * w;
  const top = (o.y / 100) * h - ((lines.length - 1) * lh) / 2;
  lines.forEach((line, i) => {
    const y = top + i * lh;
    if (o.box) {
      const tw = ctx.measureText(line).width;
      ctx.fillStyle = 'rgba(0,0,0,0.62)';
      const padX = px * 0.45;
      const r = px * 0.22;
      const bx = cx - tw / 2 - padX, by = y - lh / 2, bw = tw + padX * 2;
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, lh, r);
      ctx.fill();
    } else {
      ctx.lineWidth = Math.max(2, px * 0.12);
      ctx.strokeStyle = 'rgba(0,0,0,0.75)';
      ctx.lineJoin = 'round';
      ctx.strokeText(line, cx, y);
    }
    ctx.fillStyle = o.color;
    ctx.fillText(line, cx, y);
  });
}

/** Draw the subtitle and the text layers that are on screen at time t. */
export function drawOverlays(ctx: CanvasRenderingContext2D, w: number, h: number, t: number, cues: Cue[], style: SubStyle, layers: TextLayer[]) {
  for (const l of layers) {
    if (l.text.trim() && t >= l.start && t < l.end) drawText(ctx, w, h, { ...l, box: false });
  }
  const c = cueAt(cues, t);
  if (c) drawText(ctx, w, h, { text: c.text, font: style.font, size: style.size, color: style.color, x: 50, y: style.y, bold: style.bold, box: style.box });
}

/** Best recording format this browser has (MP4 first: plays everywhere; WebM otherwise). */
export function recorderMime(): string | undefined {
  if (typeof MediaRecorder === 'undefined') return undefined;
  return ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
    .find((m) => MediaRecorder.isTypeSupported(m));
}

/**
 * Burn the overlays into the video, in the browser: plays each clip's range once in real time, one after another,
 * draws every frame on a canvas (cropped to the chosen frame) and records it with the clips' sound and the music.
 * Overlay times are output times (0 … total). The files never leave the user's device.
 */
export async function exportVideo(clips: { src: string; in: number; out: number }[], o: {
  cues: Cue[]; style: SubStyle; layers: TextLayer[];
  frame?: Frame; sourceVolume?: number; music?: { src: string; volume: number } | null;
  onProgress?: (p: number) => void; signal?: AbortSignal;
}): Promise<{ blob: Blob; ext: string }> {
  const mime = recorderMime();
  if (!mime) throw new Error('recorder_unsupported');
  if (!clips.length) throw new Error('no_clips');

  // load every clip first and wait at its start, so there is no pause between clips in the recording
  const vids = await Promise.all(clips.map(async (c) => {
    const v = document.createElement('video');
    v.crossOrigin = 'anonymous';
    v.playsInline = true;
    v.preload = 'auto';
    v.src = c.src;
    await new Promise<void>((res, rej) => { v.onloadedmetadata = () => res(); v.onerror = () => rej(new Error('video_load_failed')); });
    v.currentTime = c.in;
    await new Promise<void>((res) => { v.onseeked = () => res(); });
    return v;
  }));
  const first = vids[0];
  const { w, h } = frameSize(o.frame ?? 'original', first.videoWidth, first.videoHeight);
  const crops = vids.map((v) => coverRect(v.videoWidth, v.videoHeight, w, h));
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const fonts = new Set([o.style.font, ...o.layers.map((l) => l.font)]);
  await Promise.all([...fonts].map((f) => document.fonts.load(`700 40px '${f}'`).catch(() => undefined)));

  // sound: the clips' own sound and the music, mixed through Web Audio into the recording only (nothing plays out loud)
  const ac = new AudioContext();
  const dest = ac.createMediaStreamDestination();
  const gainOf = (vol: number) => { const g = ac.createGain(); g.gain.value = Math.max(0, Math.min(1, vol)); g.connect(dest); return g; };
  const videoGain = gainOf(o.sourceVolume ?? 1);
  for (const v of vids) { try { ac.createMediaElementSource(v).connect(videoGain); } catch { /* no audio track */ } }
  let music: HTMLAudioElement | null = null;
  if (o.music && o.music.volume > 0) {
    music = document.createElement('audio');
    music.crossOrigin = 'anonymous';
    music.preload = 'auto';
    music.loop = true;
    music.src = o.music.src;
    await new Promise<void>((res, rej) => { music!.oncanplay = () => res(); music!.onerror = () => rej(new Error('music_load_failed')); });
    ac.createMediaElementSource(music).connect(gainOf(o.music.volume));
  }
  const stream = canvas.captureStream(30);
  for (const tr of dest.stream.getAudioTracks()) stream.addTrack(tr);
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 8_000_000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  const stopped = new Promise<void>((res) => { rec.onstop = () => res(); });

  const lens = clips.map((c, i) => Math.max(0, Math.min(c.out, vids[i].duration || c.out) - c.in));
  const total = lens.reduce((a, b) => a + b, 0) || 0.1;
  let idx = 0;
  let base = 0;
  let raf = 0;
  const finish = () => { vids[idx]?.pause(); music?.pause(); if (rec.state !== 'inactive') rec.stop(); };
  const frame = () => {
    const v = vids[idx], c = clips[idx], cr = crops[idx];
    ctx.drawImage(v, cr.sx, cr.sy, cr.sw, cr.sh, 0, 0, w, h);
    const t = base + Math.max(0, Math.min(lens[idx], v.currentTime - c.in));
    drawOverlays(ctx, w, h, t, o.cues, o.style, o.layers);
    o.onProgress?.(Math.min(1, t / total));
    if (o.signal?.aborted) { finish(); return; }
    if (v.currentTime >= c.in + lens[idx] || v.ended) {
      v.pause();
      base += lens[idx];
      idx += 1;
      if (idx >= vids.length) { idx -= 1; finish(); return; }
      void vids[idx].play();
    }
    raf = requestAnimationFrame(frame);
  };
  rec.start(250);
  await ac.resume();
  await first.play();
  if (music) { music.currentTime = 0; await music.play(); }
  raf = requestAnimationFrame(frame);
  await stopped;
  cancelAnimationFrame(raf);
  await ac.close().catch(() => undefined);
  if (o.signal?.aborted) throw new Error('aborted');
  return { blob: new Blob(chunks, { type: mime.split(';')[0] }), ext: mime.startsWith('video/mp4') ? 'mp4' : 'webm' };
}
