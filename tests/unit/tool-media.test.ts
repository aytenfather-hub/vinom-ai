import { describe, expect, it } from 'vitest';
import map from '@/config/tool-media.json';
import { tools } from '@/lib/catalog/tools';

describe('tool card media', () => {
  it('maps only real tools to small site-media files', () => {
    const slugs = new Set(tools.map((t) => t.slug));
    for (const [slug, m] of Object.entries(map as Record<string, { video?: string; poster: string }>)) {
      expect(slugs.has(slug)).toBe(true);
      expect(m.poster).toMatch(/^v1\/tool-[a-z0-9-]+-poster-s\.webp$/);
      if (m.video) expect(m.video).toMatch(/^v1\/tool-[a-z0-9-]+-s\.mp4$/);
    }
  });

  it('gives every tool card a real clip and poster', () => {
    const m = map as Record<string, { video?: string; poster: string }>;
    for (const t of tools) {
      expect(m[t.slug]?.video, t.slug).toBe(`v1/tool-${t.slug}-s.mp4`);
      expect(m[t.slug]?.poster, t.slug).toBe(`v1/tool-${t.slug}-poster-s.webp`);
    }
  });
});
