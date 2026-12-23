import { describe, expect, it } from 'vitest';
import { models } from '@/lib/catalog/models';
import { quote, defaultPriceTable } from '@/config/pricing';
import { typicalVideoRun } from '@/lib/catalog/price-examples';
import { DISPLAY_CTX } from '@/lib/catalog/tool-prices';
import { FREE_IMAGE_MAX, FREE_VIDEO_MAX, PAID_ONLY_MODELS, modelOpenFor } from '@/config/plan-models';

/** One typical run of a model (the same run the rule on the pricing page describes). */
function typicalCost(slug: string): number {
  const m = models.find((x) => x.slug === slug)!;
  if (m.kind === 'image') return quote('image.create', { model: slug, resolution: m.resolutions?.[0] ?? '1K', numImages: 1 }, DISPLAY_CTX).total;
  if (slug === 'wan-animate') return quote('video.motion', { model: slug, duration: 5, resolution: '720p' }, DISPLAY_CTX).total;
  const r = typicalVideoRun(m, defaultPriceTable);
  return quote('video.create', { model: slug, duration: r.duration, resolution: r.resolution, sound: false }, DISPLAY_CTX).total;
}

describe('free plan model lock ("from Basic")', () => {
  const gated = models.filter((m) => (m.kind === 'image' || m.kind === 'video') && !m.utility);

  it('the list is exactly the models above the stated price rule', () => {
    for (const m of gated) {
      const cost = typicalCost(m.slug);
      const max = m.kind === 'image' ? FREE_IMAGE_MAX : FREE_VIDEO_MAX;
      expect({ slug: m.slug, locked: PAID_ONLY_MODELS.has(m.slug) }).toEqual({ slug: m.slug, locked: cost > max });
    }
  });

  it('every listed slug is a real model', () => {
    for (const s of PAID_ONLY_MODELS) expect(models.some((m) => m.slug === s)).toBe(true);
  });

  it('free cannot use them, every paid plan can', () => {
    expect(modelOpenFor('free', 'veo-3-1')).toBe(false);
    expect(modelOpenFor('free', 'flux-schnell')).toBe(true);
    for (const p of ['basic', 'pro', 'ultimate', 'business']) expect(modelOpenFor(p, 'veo-3-1')).toBe(true);
  });

  it('the server refuses a locked model for free in quote() (the one place every charge goes through)', () => {
    const free = { planId: 'free', planMaxResolution: '720p', planBoostIncluded: false } as const;
    expect(() => quote('video.create', { model: 'veo-3-1-fast', duration: 4, resolution: '720p' }, free)).toThrow(/model_locked|Basic/);
    expect(() => quote('image.create', { model: 'flux-schnell', resolution: '1K', numImages: 1 }, free)).not.toThrow();
    const basic = { planId: 'basic', planMaxResolution: '1080p', planBoostIncluded: false } as const;
    expect(() => quote('video.create', { model: 'veo-3-1-fast', duration: 4, resolution: '720p' }, basic)).not.toThrow();
  });
});
