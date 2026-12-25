import type { ShowcaseItem } from '@/lib/showcase';

/**
 * The public Product Ad sample: an ad about VINOM itself (9:16, 15 s). Four shots made with the standard tier's own
 * models (Nano Banana 3 first frames → Seedance Lite 720p), joined by the platform's compose code
 * (lib/server/compose/ad-args), with the real VINOM wordmark on the end card drawn in code. Invented people only.
 */
export const PRODUCT_AD_SAMPLE = {
  src: '/samples/product-ad/vinom-720.mp4',
  poster: '/samples/product-ad/vinom.webp',
};

/** The earlier sample (replaced 2026-12-24: a private account's brand must never be public). Kept, not used. */
export const PRODUCT_AD_SAMPLE_LEGACY = {
  src: '/samples/product-ad/fruit-box-720.mp4',
  poster: '/samples/product-ad/fruit-box.webp',
  item: { name: 'product-ad-fruit-box', video: [720, 1080], poster: [480, 960] } satisfies ShowcaseItem,
};
