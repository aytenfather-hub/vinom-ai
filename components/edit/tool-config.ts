import type { EditToolSlug } from '@/lib/catalog/tools';

/** Media kind + server tool key for each edit tool (params must match config/pricing.ts toolSchemas). */
export const editToolKind: Record<EditToolSlug, 'image' | 'video'> = {
  'upscale-image': 'image',
  'remove-bg': 'image',
  inpaint: 'image',
  outpaint: 'image',
  relight: 'image',
  'upscale-video': 'video',
  stabilize: 'video',
  color: 'video',
  reframe: 'video',
  compress: 'video',
};

export const schemaOf = (slug: EditToolSlug) => (editToolKind[slug] === 'image' ? 'edit.image' : 'edit.video');

/** Colour-grade looks. Preview = CSS filter scaled by intensity t (0–1). Names live in messages (edit.color.luts.*). */
export const luts: { id: string; filter: (t: number) => string }[] = [
  { id: 'desert-gold', filter: (t) => `sepia(${0.45 * t}) saturate(${1 + 0.35 * t}) contrast(${1 + 0.08 * t}) brightness(${1 + 0.04 * t})` },
  { id: 'teal-night', filter: (t) => `hue-rotate(${-18 * t}deg) saturate(${1 + 0.2 * t}) contrast(${1 + 0.15 * t}) brightness(${1 - 0.08 * t})` },
  { id: 'noir', filter: (t) => `grayscale(${t}) contrast(${1 + 0.35 * t}) brightness(${1 - 0.05 * t})` },
  { id: 'faded-film', filter: (t) => `contrast(${1 - 0.18 * t}) saturate(${1 - 0.25 * t}) sepia(${0.2 * t}) brightness(${1 + 0.06 * t})` },
  { id: 'souk-neon', filter: (t) => `saturate(${1 + 0.8 * t}) hue-rotate(${12 * t}deg) contrast(${1 + 0.12 * t})` },
  { id: 'bleach', filter: (t) => `saturate(${1 - 0.5 * t}) contrast(${1 + 0.3 * t}) brightness(${1 + 0.05 * t})` },
  { id: 'golden-hour', filter: (t) => `sepia(${0.3 * t}) saturate(${1 + 0.25 * t}) hue-rotate(${-6 * t}deg) brightness(${1 + 0.06 * t})` },
  { id: 'cold-steel', filter: (t) => `hue-rotate(${-30 * t}deg) saturate(${1 - 0.3 * t}) contrast(${1 + 0.1 * t})` },
];

export const bgSwatches = [
  { id: 'white', css: 'var(--bone)' },
  { id: 'black', css: 'var(--on-ember)' },
  { id: 'grey', css: 'var(--surface-3)' },
  { id: 'violet', css: 'var(--ultra-soft)' },
] as const;

export const checkerboard = 'repeating-conic-gradient(var(--surface-3) 0% 25%, var(--surface-1) 0% 50%) 0 0 / 18px 18px';

/** Crop window (fractions of the source box) for a target ratio centred on a focus point. */
export function cropRect(srcRatio: number, targetRatio: number, fx: number, fy: number) {
  let w = 1;
  let h = 1;
  if (targetRatio < srcRatio) w = targetRatio / srcRatio;
  else h = srcRatio / targetRatio;
  const x = Math.max(0, Math.min(1 - w, fx - w / 2));
  const y = Math.max(0, Math.min(1 - h, fy - h / 2));
  return { x, y, w, h };
}
