import { describe, expect, it } from 'vitest';
import { quote, PricingError, FORBIDDEN_CLIENT_PRICE_KEYS } from '@/config/pricing';

const pro = { planId: 'pro', planMaxResolution: '1080p', planBoostIncluded: true } as const;
const free = { planId: 'free', planMaxResolution: '720p', planBoostIncluded: false } as const;

describe('central price table', () => {
  it('video cost scales with duration and resolution (real provider prices)', () => {
    const base = quote('video.create', { model: 'seedance-1-lite', duration: 5, resolution: '720p', aspectRatio: '16:9' }, pro as never).total;
    const longer = quote('video.create', { model: 'seedance-1-lite', duration: 10, resolution: '720p', aspectRatio: '16:9' }, pro as never).total;
    const hd = quote('video.create', { model: 'seedance-1-lite', duration: 5, resolution: '1080p', aspectRatio: '16:9' }, pro as never).total;
    const sound = quote('video.create', { model: 'seedance-1-lite', duration: 5, resolution: '720p', aspectRatio: '16:9', sound: true }, pro as never).total;
    expect(longer).toBeGreaterThan(base);
    expect(hd).toBeGreaterThan(base);
    expect(sound).toBe(base); // real models: no synthetic add-ons, the provider's per-second price is the price
    expect(quote('video.create', { model: 'seedance-1-lite', duration: 5, resolution: '480p', aspectRatio: '16:9' }, pro as never).total).toBe(15);
  });

  it('rejects a resolution the model does not offer', () => {
    expect(() => quote('video.create', { model: 'seedance-1-lite', duration: 5, resolution: '4K' }, pro as never)).toThrow(PricingError);
  });

  it('image cost scales with number of results and 4K', () => {
    const one = quote('image.create', { model: 'flux-schnell', numImages: 1, resolution: '1K' }, pro as never).total;
    const four = quote('image.create', { model: 'flux-schnell', numImages: 4, resolution: '1K' }, pro as never).total;
    expect(four).toBe(one * 4);
  });

  it('rejects unknown tools and models', () => {
    expect(() => quote('nope.tool', {}, pro as never)).toThrow(PricingError);
    expect(() => quote('video.create', { model: 'does-not-exist', duration: 5 }, pro as never)).toThrow(PricingError);
  });

  it('locks resolutions above the plan limit', () => {
    try {
      quote('video.create', { model: 'seedance-1-lite', duration: 5, resolution: '1080p' }, free as never);
      throw new Error('should have thrown');
    } catch (e) {
      expect(e).toBeInstanceOf(PricingError);
      expect((e as PricingError).code).toBe('resolution_locked');
    }
  });

  it('every quote is a positive integer with line items', () => {
    const q = quote('audio.tts', { chars: 450 }, pro as never);
    expect(Number.isInteger(q.total)).toBe(true);
    expect(q.total).toBeGreaterThan(0);
    expect(q.lines.length).toBeGreaterThan(0);
  });

  it('forbidden client keys list covers cost-like names', () => {
    for (const k of ['cost', 'credits', 'amount', 'price', 'total']) expect(FORBIDDEN_CLIENT_PRICE_KEYS).toContain(k);
  });
});

describe('audio prices (ElevenLabs Starter, ≥ 2.5× cost)', () => {
  it('speech is billed per started 100 characters, Flash 2 ✦ and v3 3 ✦', () => {
    expect(quote('audio.tts', { model: 'eleven-flash-v2-5', chars: 82 }, pro as never).total).toBe(2);
    expect(quote('audio.tts', { model: 'eleven-flash-v2-5', chars: 101 }, pro as never).total).toBe(4);
    expect(quote('audio.tts', { model: 'eleven-v3', chars: 150 }, pro as never).total).toBe(6);
  });
  it('sound effects are billed per second of audio, per variation', () => {
    expect(quote('audio.sfx', { model: 'eleven-sfx', duration: 5, variations: 1 }, pro as never).total).toBe(10);
    expect(quote('audio.sfx', { model: 'eleven-sfx', duration: 10, variations: 2 }, pro as never).total).toBe(40);
  });
  it('music is billed per started 10 seconds', () => {
    expect(quote('audio.music', { model: 'eleven-music', duration: 30 }, pro as never).total).toBe(12);
  });
  it('every real model earns at least 2.5× what the provider charges, at the cheapest credit we sell', async () => {
    const { modelBase, CREDIT_USD_FLOOR } = await import('@/config/price-table');
    for (const [slug, m] of Object.entries(modelBase)) {
      if (!m.real) continue;
      const rows = m.res ? Object.values(m.res) : [m];
      for (const r of rows) {
        if (r.providerUsdPerUnit <= 0) continue;
        expect(r.perUnit * CREDIT_USD_FLOOR / r.providerUsdPerUnit, slug).toBeGreaterThanOrEqual(2.5);
      }
    }
  });
});
