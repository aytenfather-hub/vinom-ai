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
