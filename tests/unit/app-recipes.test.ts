import { describe, expect, it } from 'vitest';
import { miniApps } from '@/components/apps/catalog';
import { APP_RECIPES, appJob } from '@/lib/catalog/app-recipes';
import { quote } from '@/config/pricing';
import { defaultPriceTable } from '@/config/price-table';
import { getModel } from '@/lib/catalog/models';

const CTX = { planId: 'free', planMaxResolution: '720p', planBoostIncluded: false } as const;

describe('mini-apps run real models at ≥ 2.5×', () => {
  // a card that opens its own page (e.g. the product-ad flow) is priced by that page, not by apps.run
  const runnable = miniApps.filter((a) => !a.link);
  it('every app in the store has a recipe on a known model', () => {
    for (const a of runnable) {
      expect(APP_RECIPES[a.slug], a.slug).toBeTruthy();
      expect(getModel(APP_RECIPES[a.slug].model), a.slug).toBeTruthy();
    }
  });
  it.each(runnable.map((a) => a.slug))('%s is priced from its model, even on the free plan', (slug) => {
    const j = appJob(slug, undefined, 'نور')!;
    const q = quote(j.tool, j.params, CTX, defaultPriceTable);
    expect(q.total).toBeGreaterThan(0);
    expect((q.total * 199) / 12000 / q.providerUsd).toBeGreaterThanOrEqual(2.5);
  });
  it('photo apps follow the photo’s shape; text apps use their own ratio', () => {
    expect(appJob('product-shot', 'Marble', '')!.params.aspectRatio).toBeUndefined();
    expect(appJob('neon-calligraphy', 'Kufic', 'نور')!.params.aspectRatio).toBe('1:1');
  });
  it('the style and the user’s words reach the prompt; quotes cannot break out', () => {
    const j = appJob('neon-calligraphy', 'Kufic', 'نور "x"')!;
    expect(j.prompt).toContain('Kufic');
    expect(j.prompt).toContain('"نور x"');
  });
});
