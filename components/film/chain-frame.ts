'use client';
/**
 * film.chain_frames · the last frame of a finished shot, taken in the browser (free: no model, no credits).
 * The video is read through our same-site media route so the canvas is allowed to read its pixels; the frame is
 * a JPEG File the caller uploads as an asset (then it is the next shot's start frame, like a picked image).
 */
import { editorMediaUrl } from '@/lib/editor/media-hosts';
import { lastFrameTime } from '@/lib/film-chain';

export class FrameError extends Error {
  constructor(public code: 'load' | 'seek' | 'tainted' | 'timeout') { super(code); }
}

const once = (el: HTMLVideoElement, ev: string, ms: number) => new Promise<void>((res, rej) => {
  const t = setTimeout(() => { cleanup(); rej(new FrameError('timeout')); }, ms);
  const ok = () => { cleanup(); res(); };
  const bad = () => { cleanup(); rej(new FrameError(ev === 'seeked' ? 'seek' : 'load')); };
  const cleanup = () => { clearTimeout(t); el.removeEventListener(ev, ok); el.removeEventListener('error', bad); };
  el.addEventListener(ev, ok, { once: true });
  el.addEventListener('error', bad, { once: true });
});

export async function lastFrameFile(url: string, name: string): Promise<File> {
  const v = document.createElement('video');
  v.crossOrigin = 'anonymous';
  v.muted = true;
  v.playsInline = true;
  v.preload = 'auto';
  v.src = editorMediaUrl(url, true);
  try {
    await once(v, 'loadedmetadata', 30_000);
    v.currentTime = lastFrameTime(v.duration);
    await once(v, 'seeked', 30_000);
    // some browsers report "seeked" before the picture is decoded
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const w = v.videoWidth, h = v.videoHeight;
    if (!w || !h) throw new FrameError('load');
    const scale = Math.min(1, 1920 / Math.max(w, h));
    const c = document.createElement('canvas');
    c.width = Math.round(w * scale); c.height = Math.round(h * scale);
    const g = c.getContext('2d');
    if (!g) throw new FrameError('load');
    g.drawImage(v, 0, 0, c.width, c.height);
    let blob: Blob | null;
    try { blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.92)); } catch { throw new FrameError('tainted'); }
    if (!blob) throw new FrameError('tainted');
    return new File([blob], `${name}.jpg`, { type: 'image/jpeg' });
  } finally {
    v.removeAttribute('src');
    v.load();
  }
}
