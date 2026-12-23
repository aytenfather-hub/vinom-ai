import type { PlanId } from '@/lib/types';

/**
 * Models the Free plan cannot use ("from Basic"). The rule, also stated on the pricing page:
 * a model is paid-only when ONE typical run costs more than
 *   - 6 credits for an image model (one image, the model's first size), or
 *   - 40 credits for a video model (the typical clip: the length nearest 5 s, at 720p or its first resolution, no sound).
 * tests/unit/plan-models.test.ts checks this list against the price table, so the list and the rule never drift apart.
 * Every other plan opens every model. The server enforces it in quote() (config/pricing.ts), the studios show 🔒.
 */
export const FREE_IMAGE_MAX = 6;
export const FREE_VIDEO_MAX = 40;

export const PAID_ONLY_MODELS: ReadonlySet<string> = new Set([
  // image
  'flux-kontext-pro',
  'flux-1-1-pro',
  'kling-image-4',
  'ideogram-4-6',
  'gpt-image-2-6',
  // video
  'veo-3-1',
  'veo-3-1-fast',
  'kling-4-5',
  'kling-2-5-turbo',
  'omni-1-2',
  'minimax-h3',
  'seedance-2-6',
  'grok-imagine-1-5',
  'muse-video-2',
  'magi-2',
  'wan-animate',
  'hailuo-02',
  'happywan',
  'wan-3',
  'veo-3-fast',
]);

/** The cheapest plan that opens every model. */
export const MODELS_UNLOCK_PLAN: PlanId = 'basic';

/** Can this plan use this model? */
export const modelOpenFor = (planId: PlanId | string | undefined, slug: string) => (planId ?? 'free') !== 'free' || !PAID_ONLY_MODELS.has(slug);
