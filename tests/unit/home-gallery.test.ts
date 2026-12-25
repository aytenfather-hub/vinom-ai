import { describe, expect, it } from 'vitest';
import recipes from '@/config/home-gallery-recipes.json';
import hq from '@/config/real-media-hq.json';
import { communityItems } from '@/lib/home-community';
import { galleryRecipe, recipeOpts } from '@/lib/catalog/home-gallery';
import { getModel } from '@/lib/catalog/models';
import { parsePending, studioHref } from '@/lib/pending-prompt';

describe('home gallery: "Try the same idea"', () => {
  it('every real example has its recipe, on a model that offers those settings', () => {
    for (const src of Object.keys(hq)) {
      if (!/\/(img-\d+\.jpg|vid-\d+\.mp4)$/.test(src)) continue;
      const r = galleryRecipe(src);
      expect(r, src).toBeTruthy();
      const m = getModel(r!.model)!;
      expect(m.aspectRatios, src).toContain(r!.ar);
      if (r!.kind === 'video') { expect(m.resolutions).toContain(r!.res); expect(m.durations).toContain(r!.dur); }
    }
    expect(Object.keys(recipes)).toHaveLength(34);
  });
  it('every tile the home page shows has a recipe of the same kind', () => {
    for (const it of communityItems(16)) expect(galleryRecipe(it.src)?.kind, it.src).toBe(it.kind);
  });
  it('the studio link carries the prompt and settings, and survives signup', () => {
    const r = galleryRecipe('/samples/videos/vid-07.mp4')!;
    const href = studioHref({ kind: r.kind, prompt: r.prompt, opts: recipeOpts(r) });
    const u = new URL(href, 'https://x.test');
    expect(u.pathname).toBe('/app/video');
    expect(u.searchParams.get('prompt')).toBe(r.prompt);
    expect([u.searchParams.get('model'), u.searchParams.get('ar'), u.searchParams.get('res'), u.searchParams.get('dur')]).toEqual(['seedance-1-lite', '1:1', '480p', '5']);
    const saved = parsePending(JSON.stringify({ kind: 'video', prompt: r.prompt, at: 1000, opts: { ...recipeOpts(r), evil: '<x>' } }), 2000);
    expect(saved?.opts).toEqual({ model: 'seedance-1-lite', ar: '1:1', res: '480p', dur: '5' });
    expect(parsePending(JSON.stringify({ kind: 'image', prompt: 'a', at: 1000, opts: { model: 'a b"><' } }), 2000)?.opts).toBeUndefined();
  });
});
