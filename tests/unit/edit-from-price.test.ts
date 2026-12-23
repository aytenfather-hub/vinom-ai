import { describe, expect, it } from 'vitest';
import { quote } from '@/config/pricing';
import { defaultPriceTable, editToolFrom, EDIT_FROM_SECONDS, type PriceTable } from '@/config/price-table';
import { editTools, tools } from '@/lib/catalog/tools';
import { models, durationsFor } from '@/lib/catalog/models';
import { longVideoRun, pricesSound, typicalVideoRun } from '@/lib/catalog/price-examples';

const CTX = { planId: 'ultimate', planMaxResolution: '4K', planBoostIncluded: true } as const;
const IMAGE = ['upscale-image', 'remove-bg', 'inpaint', 'outpaint', 'relight'];
const charged = (slug: string, table: PriceTable) =>
  IMAGE.includes(slug)
    ? quote('edit.image', { tool: slug, scale: 2 }, CTX, table).total
    : quote('edit.video', { tool: slug, duration: EDIT_FROM_SECONDS, targetResolution: '1080p' }, CTX, table).total;

describe('edit tools: one price source for /tools, /pricing.md and the Generate button', () => {
  it('the "from" price is exactly what the server charges for one image / a 5-second clip', () => {
    for (const slug of editTools) expect(editToolFrom(slug), slug).toBe(charged(slug, defaultPriceTable));
  });
  it('follows a changed price table (admin edits pricing_rules)', () => {
    const t: PriceTable = {
      modelBase: { ...defaultPriceTable.modelBase, 'topaz-video-upscale': { ...defaultPriceTable.modelBase['topaz-video-upscale'], res: { '1080p': { perUnit: 9, providerUsdPerUnit: 0.02 }, '4K': { perUnit: 20, providerUsdPerUnit: 0.08 } } } },
      toolBase: Object.fromEntries(Object.entries(defaultPriceTable.toolBase).map(([k, v]) => [k, { ...v, perUnit: v.perUnit + 3 }])),
    };
    for (const slug of editTools) expect(editToolFrom(slug, t), slug).toBe(charged(slug, t));
  });
  it('the tool cards show that price (no typed numbers)', () => {
    for (const x of tools.filter((y) => y.category === 'edit')) expect(x.fromCost, x.slug).toBe(editToolFrom(x.slug));
  });
});

describe('video price examples', () => {
  const video = models.filter((m) => m.kind === 'video' && !m.utility && m.slug !== 'wan-animate');
  it('only price runs the model can really make', () => {
    for (const m of video) for (const run of [typicalVideoRun(m, defaultPriceTable), longVideoRun(m, defaultPriceTable)]) {
      expect(m.resolutions, m.slug).toContain(run.resolution);
      const d = durationsFor(m, run.resolution);
      if (d.length) expect(d, m.slug).toContain(run.duration);
    }
  });
  it('name sound where it changes the price (Veo 3.1, Veo 3.1 Fast)', () => {
    expect(video.filter((m) => pricesSound(m.slug, defaultPriceTable)).map((m) => m.slug).sort()).toEqual(['veo-3-1', 'veo-3-1-fast']);
    const veo = models.find((m) => m.slug === 'veo-3-1')!;
    const run = typicalVideoRun(veo, defaultPriceTable);
    expect(run).toEqual({ duration: 4, resolution: '720p', sound: false, soundMatters: true });
  });
  it('/pricing.md labels the Veo run "without sound" with the silent price', async () => {
    const { pricingMarkdown } = await import('@/lib/seo/llms');
    const md = await pricingMarkdown('https://vinomai.com');
    const silent = (slug: string) => quote('video.create', { model: slug, duration: 4, resolution: '720p', sound: false }, CTX).total;
    expect(md).toContain(`| ${silent('veo-3-1')} ✦ (4s, 720p, without sound) |`);
    expect(md).toContain(`| ${silent('veo-3-1-fast')} ✦ (4s, 720p, without sound) |`);
    for (const x of tools.filter((y) => y.category === 'edit')) expect(md).toContain(`| ${x.name.en} | `);
  });
});
