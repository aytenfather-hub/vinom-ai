import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/supabase/admin', () => ({ createServiceClient: () => ({}) }));
vi.mock('@/lib/server/gen/catalog', () => ({ liveCatalog: async () => ({}) }));
vi.mock('@/lib/server/gen/agents', () => ({ CLAUDE_MODEL: 'x', claudeUsd: () => 0 }));

const { candidatesFor, rulePick } = await import('@/lib/server/gen/auto-pick');
const { defaultPriceTable } = await import('@/config/pricing');
const { models } = await import('@/lib/catalog/models');

const on = (s: string) => models.find((m) => m.slug === s)?.enabled === true;
const need = (o: Partial<Parameters<typeof candidatesFor>[0]>) => ({ kind: 'video' as const, prompt: 'a cat', hasImage: false, hasEnd: false, sound: false, locale: 'ar' as const, ...o });

describe('auto pick candidates', () => {
  it('only enabled models of the right kind, cheapest first, with a price', () => {
    const c = candidatesFor(need({}), on, defaultPriceTable);
    expect(c.length).toBeGreaterThan(0);
    for (const x of c) {
      expect(on(x.slug)).toBe(true);
      expect(models.find((m) => m.slug === x.slug)?.kind).toBe('video');
      expect(x.credits).toBeGreaterThan(0);
    }
    expect([...c].sort((a, b) => a.credits - b.credits).map((x) => x.slug)).toEqual(c.map((x) => x.slug));
  });
  it('respects image / end frame / sound needs', () => {
    for (const x of candidatesFor(need({ hasImage: true, hasEnd: true }), on, defaultPriceTable)) {
      expect(x.caps).toContain('image-to-video');
      expect(x.caps).toContain('start-end-frame');
    }
    for (const x of candidatesFor(need({ sound: true }), on, defaultPriceTable)) expect(x.caps).toContain('sound');
  });
  it('rule: text-in-image prompts go to a typography model when one is on', () => {
    const c = candidatesFor(need({ kind: 'image', prompt: 'بوستر مكتوب عليه «عرض»' }), on, defaultPriceTable);
    const p = rulePick(need({ kind: 'image', prompt: 'بوستر مكتوب عليه «عرض»' }), c);
    if (c.some((x) => x.slug === 'ideogram-4-6')) expect(p?.slug).toBe('ideogram-4-6');
    expect(rulePick(need({}), [])).toBeNull();
  });
});
