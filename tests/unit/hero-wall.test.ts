import { describe, expect, it } from 'vitest';
import wall from '@/config/hero-wall.json';

describe('hero wall media', () => {
  const W = wall as { posters: string[]; videos: Record<string, string> };
  it('uses small site-media files only', () => {
    for (const p of W.posters) expect(p).toMatch(/^v1\/[a-z0-9-]+-s\.webp$/);
    for (const v of Object.values(W.videos)) expect(v).toMatch(/^v1\/wall-\d{2}-s\.mp4$/);
  });
  it('gives each column at most one clip, on a poster that is on the wall at the clip slot', () => {
    const cols = 5;
    const per = Math.ceil(W.posters.length / cols);
    for (const key of Object.keys(W.videos)) {
      const at = W.posters.indexOf(key);
      expect(at, key).toBeGreaterThanOrEqual(0);
      expect(at % per, key).toBe(1); // the component plays clips only at index 1 of a column
    }
    expect(Object.keys(W.videos).length).toBeLessThanOrEqual(cols);
  });
});

describe('hero wall posters on phones (speed, 2026-12-24)', () => {
  it('a 412 px phone at DPR 2.625 picks the 480 px poster, which is still sharper than its screen', async () => {
    const { readFileSync } = await import('node:fs');
    const src = readFileSync('components/marketing/hero-wall.tsx', 'utf8');
    const vw = Number(/TILE_SIZES = '\(min-width: 768px\) 26vw, (\d+)vw'/.exec(src)?.[1]);
    expect(vw).toBe(40);
    const need = Math.ceil(412 * (vw / 100) * 2.625); // what the browser asks for
    expect(need).toBeLessThanOrEqual(480);
    const tileCss = 170; // measured tile width on that phone
    expect(480 / tileCss).toBeGreaterThan(2.625);
  });
});
