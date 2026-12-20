import { describe, expect, it } from 'vitest';
import { quote } from '@/config/pricing';
import { CREDIT_USD_FLOOR } from '@/config/price-table';
import { AD_TIERS, defaultTrim, MAX_ACTIVE_ADS, MAX_PRODUCTS, SHOTS } from '@/lib/server/ads/product-ad';

const ctx = { planId: 'pro' as const, planMaxResolution: '4K' as const, planBoostIncluded: false };

function adTotal(tier: keyof typeof AD_TIERS) {
  const t = AD_TIERS[tier];
  const frame = quote('image.create', { model: 'nano-banana-3', resolution: t.frameRes, aspectRatio: '9:16', numImages: 1 }, ctx);
  const clip = quote('video.create', { model: t.videoModel, duration: t.duration, resolution: t.videoRes, aspectRatio: '9:16' }, ctx);
  const music = quote('audio.music', { model: 'eleven-music', duration: 30 }, ctx);
  return { credits: SHOTS * (frame.total + clip.total) + music.total, usd: SHOTS * (frame.providerUsd + clip.providerUsd) + music.providerUsd };
}

describe('product ad', () => {
  it('limits match the brief', () => {
    expect(SHOTS).toBe(7);
    expect(MAX_PRODUCTS).toBe(5);
    expect(MAX_ACTIVE_ADS).toBe(2);
  });

  it.each(['standard', 'pro'] as const)('%s quote keeps at least 2.5x the real cost', (tier) => {
    const { credits, usd } = adTotal(tier);
    expect(credits).toBeGreaterThan(0);
    expect((credits * CREDIT_USD_FLOOR) / usd).toBeGreaterThanOrEqual(2.5);
  });

  it('pro costs more than standard', () => {
    expect(adTotal('pro').credits).toBeGreaterThan(adTotal('standard').credits);
  });

  it.each(['standard', 'pro'] as const)('%s trims stay inside the clip and give fast cuts', (tier) => {
    const clip = AD_TIERS[tier].duration;
    for (const last of [false, true]) {
      const { from, to } = defaultTrim(tier, last);
      expect(from).toBeGreaterThanOrEqual(0);
      expect(to).toBeLessThanOrEqual(clip);
      expect(to - from).toBeGreaterThanOrEqual(2.6);
      expect(to - from).toBeLessThanOrEqual(3.5);
    }
  });
});
