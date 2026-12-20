import type { ShowcaseItem } from '@/lib/showcase';

/** The Fruit Box ad (9:16, composed on the server from the owner's generations): local fallback + v2 renditions (1080p master). */
export const PRODUCT_AD_SAMPLE = {
  src: '/samples/product-ad/fruit-box-720.mp4',
  poster: '/samples/product-ad/fruit-box.webp',
  item: { name: 'product-ad-fruit-box', video: [720, 1080], poster: [480, 960] } satisfies ShowcaseItem,
};
