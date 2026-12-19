import { cueAt, type Cue } from './cues';

/** How subtitles look (sizes are % of the video height, so preview and export match at any size). */
export type SubStyle = { font: string; size: number; color: string; box: boolean; y: number; bold: boolean };
/** A text layer on top of the video, shown between start and end (seconds). x / y are % of the frame (centre of the text). */
export type TextLayer = { id: string; text: string; font: string; size: number; color: string; x: number; y: number; start: number; end: number; bold: boolean };

export const defaultSubStyle: SubStyle = { font: 'Cairo', size: 5.5, color: '#ffffff', box: true, y: 86, bold: true };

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
 * Burn the overlays into the video, in the browser: plays the trimmed range once in real time, draws each frame
 * on a canvas and records it with the original sound. The file never leaves the user's device.
 */
export async function exportVideo(src: string, o: { start: number; end: number; cues: Cue[]; style: SubStyle; layers: TextLayer[]; onProgress?: (p: number) => void; signal?: AbortSignal }): Promise<{ blob: Blob; ext: string }> {
  const mime = recorderMime();
  if (!mime) throw new Error('recorder_unsupported');
  const v = document.createElement('video');
  v.crossOrigin = 'anonymous';
  v.playsInline = true;
  v.preload = 'auto';
  v.src = src;
  await new Promise<void>((res, rej) => { v.onloadedmetadata = () => res(); v.onerror = () => rej(new Error('video_load_failed')); });
  const scale = Math.min(1, 1920 / Math.max(v.videoWidth, v.videoHeight));
  const w = Math.round((v.videoWidth * scale) / 2) * 2;
  const h = Math.round((v.videoHeight * scale) / 2) * 2;
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const fonts = new Set([o.style.font, ...o.layers.map((l) => l.font)]);
  await Promise.all([...fonts].map((f) => document.fonts.load(`700 40px '${f}'`).catch(() => undefined)));

  // sound: through Web Audio into the recording only (nothing plays out loud while exporting)
  const ac = new AudioContext();
  const dest = ac.createMediaStreamDestination();
  try { ac.createMediaElementSource(v).connect(dest); } catch { /* no audio track */ }
  const stream = canvas.captureStream(30);
  for (const tr of dest.stream.getAudioTracks()) stream.addTrack(tr);
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 8_000_000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  const stopped = new Promise<void>((res) => { rec.onstop = () => res(); });

  v.currentTime = o.start;
  await new Promise<void>((res) => { v.onseeked = () => res(); });
  const end = Math.min(o.end, v.duration || o.end);
  let raf = 0;
  const frame = () => {
    ctx.drawImage(v, 0, 0, w, h);
    drawOverlays(ctx, w, h, v.currentTime, o.cues, o.style, o.layers);
    o.onProgress?.(Math.min(1, (v.currentTime - o.start) / Math.max(0.1, end - o.start)));
    if (v.currentTime >= end || v.ended || o.signal?.aborted) { v.pause(); if (rec.state !== 'inactive') rec.stop(); return; }
    raf = requestAnimationFrame(frame);
  };
  rec.start(250);
  await ac.resume();
  await v.play();
  raf = requestAnimationFrame(frame);
  await stopped;
  cancelAnimationFrame(raf);
  await ac.close().catch(() => undefined);
  if (o.signal?.aborted) throw new Error('aborted');
  return { blob: new Blob(chunks, { type: mime.split(';')[0] }), ext: mime.startsWith('video/mp4') ? 'mp4' : 'webm' };
}
