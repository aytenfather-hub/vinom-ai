import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/site-media', () => ({ SITE_MEDIA_ORIGIN: 'https://media.example', SITE_MEDIA_BASE: 'https://media.example/site-media/' }));

describe('worldwide examples in the home gallery', () => {
  it('every example is a public tool clip with its real Kling recipe', async () => {
    const { GLOBAL_EXAMPLES, globalTiles } = await import('@/lib/catalog/global-gallery');
    const tiles = globalTiles();
    expect(tiles).toHaveLength(GLOBAL_EXAMPLES.length);
    for (const t of tiles) {
      expect(t.src).toMatch(/^https:\/\/media\.example\/site-media\/v1\/tool-[a-z-]+-s\.mp4$/);
      expect(t.item?.name).toMatch(/^tool-/);
      expect(t.recipe).toMatchObject({ kind: 'video', model: 'kling-2-5-turbo', ar: '16:9', res: '1080p', dur: 5 });
      expect(t.recipe.prompt.length).toBeGreaterThan(40);
    }
    expect(new Set(GLOBAL_EXAMPLES.map((g) => g.generationId)).size).toBe(GLOBAL_EXAMPLES.length);
  });

  it('half the tiles are worldwide, the rest stay as they were', async () => {
    const { communityItems } = await import('@/lib/home-community');
    const { globalTiles, mixGlobal } = await import('@/lib/catalog/global-gallery');
    const before = communityItems(16);
    const after = mixGlobal<import("@/lib/catalog/global-gallery").MixTile>(before, globalTiles());
    expect(after.filter((t) => t.recipe)).toHaveLength(8);
    after.forEach((t, i) => { if (i % 2 === 0) expect(t).toEqual(before[i]); });
    expect(mixGlobal(before, [])).toEqual(before);
  });

  it('behind home.global_gallery, with an honest heading on the apps page', () => {
    expect(readFileSync('lib/server/try-idea.ts', 'utf8')).toContain("featureOn('home.global_gallery')");
    expect(readFileSync('components/apps/apps-store.tsx', 'utf8')).toContain("t(global ? 'featuredGlobal' : 'featured')");
    expect(readFileSync('app/api/catalog/route.ts', 'utf8')).toContain("'home.global_gallery'");
    expect(JSON.parse(readFileSync('messages/ar/apps.json', 'utf8')).featuredGlobal).toBe('مختارات من كل العالم');
  });
});
