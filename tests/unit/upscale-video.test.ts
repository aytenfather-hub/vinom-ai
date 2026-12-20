import { describe, it, expect } from 'vitest';
import { upscaleFactor } from '@/lib/server/gen/engine';
import { quote } from '@/config/pricing';
import { CREDIT_USD_FLOOR } from '@/config/price-table';

describe('video upscale', () => {
  it('works out the factor from the short side', () => {
    expect(upscaleFactor(720, '1080p')).toBe(1.5);
    expect(upscaleFactor(540, '4K')).toBe(4);
    expect(upscaleFactor(480, '4K')).toBe(4); // capped at Topaz's 4×
    expect(upscaleFactor(1080, '1080p')).toBeNull(); // already there
    expect(upscaleFactor(1000, '1080p')).toBeNull(); // too small a step to be worth a charge
    expect(upscaleFactor(720, '720p')).toBeNull();
  });
  it('prices per second by the target resolution with ≥ 2.5× margin', () => {
    const ctx = { plan: 'pro', planMaxResolution: '4K', planBoostIncluded: false } as never;
    const hd = quote('edit.video', { tool: 'upscale-video', duration: 5, targetResolution: '1080p' }, ctx);
    const uhd = quote('edit.video', { tool: 'upscale-video', duration: 5, targetResolution: '4K' }, ctx);
    expect(hd.total).toBe(20);
    expect(uhd.total).toBe(65);
    expect((hd.total * CREDIT_USD_FLOOR) / (5 * 0.02)).toBeGreaterThanOrEqual(2.5);
    expect((uhd.total * CREDIT_USD_FLOOR) / (5 * 0.08)).toBeGreaterThanOrEqual(2.5);
  });
});
