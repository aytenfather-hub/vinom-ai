import { describe, it, expect } from 'vitest';
import { relightSize } from '@/lib/server/gen/engine';
import { lightSide, relightPrompt } from '@/lib/server/gen/inputs';
import { quote } from '@/config/pricing';
import { CREDIT_USD_FLOOR } from '@/config/price-table';

describe('relight', () => {
  it('keeps the shape at ≤ 1 MP, sides a multiple of 8', () => {
    const a = relightSize(1817, 2272);
    expect(a.w * a.h).toBeLessThanOrEqual(1_000_000);
    expect(a.w % 8).toBe(0);
    expect(a.h % 8).toBe(0);
    expect(Math.abs(a.w / a.h - 1817 / 2272)).toBeLessThan(0.02);
    expect(relightSize(640, 480)).toEqual({ w: 640, h: 480 });
  });
  it('maps the light pad to a side', () => {
    expect(lightSide(0.1, 0.5)).toBe('Left');
    expect(lightSide(0.9, 0.5)).toBe('Right');
    expect(lightSide(0.5, 0.08)).toBe('Top');
    expect(lightSide(0.5, 0.95)).toBe('Bottom');
    expect(lightSide(0.5, 0.5)).toBe('None');
  });
  it('describes the light the user set', () => {
    const t = relightPrompt('', { temperature: 3000, intensity: 90, lightX: 0.1, lightY: 0.5 });
    expect(t).toContain('warm golden');
    expect(t).toContain('strong');
    expect(t).toContain('from the left');
    expect(relightPrompt('sunset', {})).toMatch(/^sunset, /);
  });
  it('costs 16 credits with ≥ 2.5× margin', () => {
    const q = quote('edit.image', { tool: 'relight' }, { plan: 'free', planMaxResolution: '720p', planBoostIncluded: false } as never);
    expect(q.total).toBe(16);
    expect((q.total * CREDIT_USD_FLOOR) / 0.1).toBeGreaterThanOrEqual(2.5);
  });
});
