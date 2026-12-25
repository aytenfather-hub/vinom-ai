import 'server-only';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { MediaKind } from '@/lib/types';
import { WORDMARK_SVG } from './watermark-mark';
import { ffmpegVersion, runFfmpeg } from '@/lib/server/compose/ffmpeg';

/**
 * Free-plan watermark (flag gen.watermark). A small, semi-transparent VINOM wordmark in the bottom
 * corner, burned in on the server before the file is stored, so it cannot be removed in the browser.
 * Images: sharp. Video: ffmpeg when the server has it (otherwise the file is kept as is and logged).
 * Audio: unchanged. Any failure returns the original bytes: a watermark never costs the user a result.
 */
const OPACITY = 0.55;

export async function markPng(width: number): Promise<Buffer> {
  const sharp = (await import('sharp')).default;
  const w = Math.max(64, Math.round(width));
  const h = Math.round((w * 110) / 595);
  const svg = WORDMARK_SVG.replace('<svg ', `<svg width="${w}" height="${h}" opacity="${OPACITY}" `);
  return sharp(Buffer.from(svg)).png().toBuffer();
}

/** Mark width and margin for a frame: about 14% of the short side ×1.6, never tiny. */
export function markBox(width: number, height: number) {
  const short = Math.min(width, height);
  const w = Math.round(Math.min(width * 0.28, Math.max(72, short * 0.22)));
  const margin = Math.round(Math.max(8, short * 0.03));
  return { w, h: Math.round((w * 110) / 595), margin };
}

export async function watermarkImage(bytes: Uint8Array): Promise<Uint8Array> {
  const sharp = (await import('sharp')).default;
  const img = sharp(Buffer.from(bytes));
  const meta = await img.metadata();
  if (!meta.width || !meta.height) return bytes;
  const { w, h, margin } = markBox(meta.width, meta.height);
  const mark = await markPng(w);
  // keepXmp: the provider's own XMP (e.g. its AI DigitalSourceType) survives the re-encode; our label is merged in later (storeFile)
  const out = img.composite([{ input: mark, left: meta.width - w - margin, top: meta.height - h - margin }]).keepXmp();
  const fmt = meta.format === 'jpeg' ? out.jpeg({ quality: 92 }) : meta.format === 'webp' ? out.webp({ quality: 92 }) : out.png();
  return new Uint8Array(await fmt.toBuffer());
}

/** The site's own bundled ffmpeg (lib/server/compose/ffmpeg): the host has no system ffmpeg on its PATH. */
let ffmpegOk: Promise<boolean> | undefined;
function hasFfmpeg(): Promise<boolean> {
  ffmpegOk ??= ffmpegVersion().then((v) => !!v, () => false);
  return ffmpegOk;
}

/** x264 options for the watermark encode: few threads and a short lookahead (the host caps memory per process). */
export function watermarkArgs(input: string, mark: string, out: string, margin: number): string[] {
  return ['-hide_banner', '-loglevel', 'error', '-y', '-filter_threads', '2', '-i', input, '-i', mark, '-filter_complex', `overlay=W-w-${margin}:H-h-${margin}`,
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-threads', '2', '-x264-params', 'rc-lookahead=10', '-pix_fmt', 'yuv420p', '-c:a', 'copy', '-movflags', '+faststart', out];
}

export async function watermarkVideo(bytes: Uint8Array, width: number, height: number): Promise<Uint8Array | null> {
  if (!(await hasFfmpeg())) return null;
  const dir = await mkdtemp(join(tmpdir(), 'vwm-'));
  try {
    const { w, margin } = markBox(width, height);
    await writeFile(join(dir, 'in.mp4'), bytes);
    await writeFile(join(dir, 'mark.png'), await markPng(w));
    await runFfmpeg(watermarkArgs(join(dir, 'in.mp4'), join(dir, 'mark.png'), join(dir, 'out.mp4'), margin), 180_000);
    return new Uint8Array(await readFile(join(dir, 'out.mp4')));
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

/** Watermark one output. Never throws: on any problem the original bytes come back (and it is logged). */
export async function applyWatermark(kind: MediaKind, bytes: Uint8Array, dims?: { width?: number; height?: number }): Promise<{ bytes: Uint8Array; applied: boolean }> {
  try {
    if (kind === 'image') return { bytes: await watermarkImage(bytes), applied: true };
    if (kind === 'video' && dims?.width && dims?.height) {
      const v = await watermarkVideo(bytes, dims.width, dims.height);
      if (v) return { bytes: v, applied: true };
      console.warn('[watermark] ffmpeg not available: video stored without a watermark');
    }
  } catch (e) {
    console.error('[watermark] failed, keeping original', (e as Error).message.slice(0, 200));
  }
  return { bytes, applied: false };
}
