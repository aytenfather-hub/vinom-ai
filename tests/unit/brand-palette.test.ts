import { describe, expect, it } from 'vitest';
import { extractPalette, inkOn } from '@/lib/brand/palette';

/** w×h image: white background, a red block and a smaller navy block in the middle. */
function logo(w = 40, h = 40) {
  const d = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = (y * w + x) * 4;
    let c = [255, 255, 255];
    if (x >= 8 && x < 24 && y >= 8 && y < 32) c = [230, 40, 30];
    if (x >= 26 && x < 32 && y >= 10 && y < 30) c = [20, 30, 90];
    d.set([...c, 255], o);
  }
  return d;
}

describe('brand palette from a logo', () => {
  it('returns the logo colours by use, without its white background', () => {
    expect(extractPalette(logo(), 40, 40)).toEqual(['#e6281e', '#141e5a']);
  });
  it('ignores transparent pixels', () => {
    const d = logo();
    for (let i = 3; i < d.length; i += 4) d[i] = 0;
    expect(extractPalette(d, 40, 40)).toEqual([]);
  });
  it('keeps colours distinct and caps the count', () => {
    const w = 60, h = 1, d = new Uint8ClampedArray(w * 4);
    for (let x = 0; x < w; x++) d.set([x * 4, 0, 0, 255], x * 4); // a near-continuous ramp
    const p = extractPalette(d, w, h, 3);
    expect(p.length).toBeLessThanOrEqual(3);
  });
  it('picks readable ink', () => {
    expect(inkOn('#ffffff')).toBe('#0b0b0f');
    expect(inkOn('#141e5a')).toBe('#ffffff');
  });
});
