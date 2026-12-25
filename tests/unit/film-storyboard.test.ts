import { describe, expect, it } from 'vitest';
import { quote } from '@/config/pricing';
import { getModel } from '@/lib/catalog/models';
import { buildStoryboard, STORY_LENGTHS, STORY_STYLES } from '@/lib/film-storyboard';
import { saveHandoff, takeHandoff } from '@/lib/editor/handoff';
import { shotParams } from '@/components/film/types';
import { filmShotAsVideo } from '@/lib/film-shot';

let n = 0;
const id = (p: string) => `${p}_${++n}`;
const CTX = { planId: 'free', planMaxResolution: '720p', planBoostIncluded: false } as const;

describe('film storyboard from an idea (free)', () => {
  it('splits the idea into scenes with one priced, valid shot each, same character everywhere', () => {
    for (const length of STORY_LENGTHS) for (const style of STORY_STYLES) {
      const f = buildStoryboard({ idea: 'قهوة عربية في بيت قديم وقت الغروب', length, style, aspect: '9:16', characterId: 'chr_1', locale: 'ar' }, id);
      expect(f.scenes.length).toBe({ 15: 3, 30: 6, 60: 6 }[length]);
      expect(f.scenes.reduce((a, sc) => a + sc.shots[0].duration, 0)).toBe(length);
      const def = getModel(f.settings.model)!;
      expect(def.resolutions).toContain(f.settings.resolution);
      for (const sc of f.scenes) {
        expect(sc.shots).toHaveLength(1);
        const s = sc.shots[0];
        expect(s.characters).toEqual(['chr_1']);
        expect(s.prompt).toContain('قهوة عربية');
        expect(def.durations).toContain(s.duration);
        // the shot has a price on the free plan, and it runs as a video at that same price
        const sp = shotParams(s, f.settings);
        const price = quote('film.shot', sp, CTX).total;
        expect(price).toBeGreaterThan(0);
        const v = filmShotAsVideo({ tool: 'film.shot', prompt: s.prompt, params: { ...sp, aspectRatio: f.settings.aspectRatio } });
        expect(v.params.aspectRatio).toBe('9:16');
        expect(quote('video.create', v.params, CTX).total).toBe(price);
      }
    }
  });
  it('no character → empty list; English titles', () => {
    const f = buildStoryboard({ idea: '  a  lighthouse   in a storm ', length: 15, style: 'cinematic', aspect: '16:9', locale: 'en' }, id);
    expect(f.scenes.map((s) => s.title)).toEqual(['1. Establishing', '2. Action', '3. Closing']);
    expect(f.scenes[0].shots[0].characters).toEqual([]);
    expect(f.scenes[0].shots[0].prompt).toContain('a lighthouse in a storm');
  });
});

describe('film → editor handoff', () => {
  const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }; };
  it('reads once, in order; stale or bad links are dropped', () => {
    const s = mem();
    saveHandoff([{ id: 'a', url: 'https://cdn.example/a.mp4' }, { id: 'b', url: 'javascript:alert(1)' }, { id: 'c', url: '/api/editor/media?u=x' }], s);
    expect(takeHandoff(s).map((c) => c.id)).toEqual(['a', 'c']);
    expect(takeHandoff(s)).toEqual([]);
    saveHandoff([{ id: 'a', url: 'https://cdn.example/a.mp4' }], s);
    expect(takeHandoff(s, Date.now() + 11 * 60_000)).toEqual([]);
  });
});
