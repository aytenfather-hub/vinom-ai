import { z } from 'zod';

/**
 * Inpaint masks and outpaint canvases, computed on the server from what the edit studio sends.
 * Strokes use the brush canvas' coordinates: points 0–1 of the image box, size relative to its width
 * (see components/edit/brush-canvas.tsx).
 */
export const strokesSchema = z
  .array(z.object({
    size: z.number().min(0.002).max(0.5),
    erase: z.boolean().optional(),
    points: z.array(z.tuple([z.number().min(-0.1).max(1.1), z.number().min(-0.1).max(1.1)])).min(1).max(2000),
  }))
  .min(1)
  .max(200)
  .refine((s) => s.reduce((n, x) => n + x.points.length, 0) <= 8000, 'too many brush points');

export type MaskStroke = z.infer<typeof strokesSchema>[number];

const r1 = (n: number) => Math.round(n * 10) / 10;

/** White = repaint, black = keep (FLUX Fill). Same size as the image, as the provider requires. */
export function maskSvg(strokes: MaskStroke[], w: number, h: number): string {
  const body = strokes.map((s) => {
    const color = s.erase ? '#000' : '#fff';
    const width = r1(s.size * w);
    if (s.points.length === 1) {
      const [x, y] = s.points[0];
      return `<circle cx="${r1(x * w)}" cy="${r1(y * h)}" r="${r1(width / 2)}" fill="${color}"/>`;
    }
    const d = s.points.map(([x, y], i) => `${i ? 'L' : 'M'}${r1(x * w)} ${r1(y * h)}`).join('');
    return `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="#000"/>${body}</svg>`;
}

export async function renderMaskPng(strokes: MaskStroke[], w: number, h: number): Promise<{ png: Buffer; coverage: number }> {
  const sharp = (await import('sharp')).default;
  const img = sharp(Buffer.from(maskSvg(strokes, w, h))).flatten({ background: '#000' }).greyscale();
  const png = await img.clone().png().toBuffer();
  const { channels } = await img.clone().stats();
  return { png, coverage: Math.round((channels[0]?.mean ?? 0) / 2.55) }; // % of the image painted white
}

export type OutpaintDir = 'all' | 'left' | 'right' | 'up' | 'down';
const RATIO: Record<string, number> = { '16:9': 16 / 9, '9:16': 9 / 16, '1:1': 1, '4:5': 4 / 5, '21:9': 21 / 9, '3:2': 3 / 2, '2:3': 2 / 3, '4:3': 4 / 3, '3:4': 3 / 4, '5:4': 5 / 4 };
export const OUTPAINT_MAX = 5000;

/**
 * Bria Expand canvas mode: the smallest canvas of the chosen ratio that holds the image, grown by `amount`,
 * with the image placed so the new area opens in the chosen direction. Capped at 5000 px a side.
 */
export function outpaintCanvas(w: number, h: number, ratio: string, amount: number, dir: OutpaintDir) {
  const r = RATIO[ratio] ?? w / h;
  const a = Math.min(2, Math.max(1.05, amount));
  let W = Math.max(w, h * r) * a;
  let H = W / r;
  if (H < h * a) { H = h * a; W = H * r; }
  const k = Math.min(1, OUTPAINT_MAX / Math.max(W, H));
  const cw = Math.round(W * k), ch = Math.round(H * k);
  const iw = Math.round(w * k), ih = Math.round(h * k);
  const cx = Math.round((cw - iw) / 2), cy = Math.round((ch - ih) / 2);
  const x = dir === 'left' ? cw - iw : dir === 'right' ? 0 : cx;
  const y = dir === 'up' ? ch - ih : dir === 'down' ? 0 : cy;
  return { canvas: [cw, ch] as [number, number], size: [iw, ih] as [number, number], location: [x, y] as [number, number] };
}

/** Canvas size for a frame of `aspect` (e.g. '9:16') with its long side at `long` px, both sides even. */
export function frameSize(aspect: string, long = 1280): { w: number; h: number } | null {
  const r = RATIO[aspect];
  if (!r) return null;
  const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);
  return r >= 1 ? { w: even(long), h: even(long / r) } : { w: even(long * r), h: even(long) };
}

/**
 * A photo fitted whole into a frame of another shape (nothing cropped), over a blurred copy of itself, so a video
 * model that follows the first frame's shape makes the ad in the shape the user picked. null when it already fits.
 */
export async function fitToFrame(bytes: Buffer, aspect: string): Promise<Buffer | null> {
  const size = frameSize(aspect);
  if (!size) return null;
  const sharp = (await import('sharp')).default;
  const meta = await sharp(bytes).metadata();
  if (!meta.width || !meta.height) return null;
  if (Math.abs(meta.width / meta.height / (size.w / size.h) - 1) < 0.05) return null;
  // the photo whole in the middle, over a blurred, enlarged copy of itself (no flat bars for the model to keep)
  const bg = await sharp(bytes).rotate().resize({ width: size.w, height: size.h, fit: 'cover' }).blur(28).modulate({ brightness: 0.9 }).toBuffer();
  const fg = await sharp(bytes).rotate().resize({ width: size.w, height: size.h, fit: 'inside' }).toBuffer();
  return sharp(bg).composite([{ input: fg, gravity: 'center' }]).jpeg({ quality: 92 }).toBuffer();
}
