import { describe, expect, it } from 'vitest';
import { cheapestRuns, typical } from '@/lib/catalog/plan-estimate';
import { demoLiveCatalog } from '@/lib/catalog/demo-live';
import { models } from '@/lib/catalog/models';

describe('plan cards: «up to ≈ N videos / images»', () => {
  const live = demoLiveCatalog();
  it('uses the cheapest open run, priced like the server charges', () => {
    const r = cheapestRuns(live);
    expect(r.video && r.image).toBeTruthy();
    const all = models.filter((m) => (m.kind === 'video' || m.kind === 'image') && !m.utility && !m.comingSoon).map((m) => ({ m, p: typical(m, live) })).filter((x) => x.p);
    for (const { m, p } of all) expect(p!.total).toBeGreaterThanOrEqual(r[m.kind as 'video' | 'image']!.total);
    console.log('cheapest', r);
  });
  it('leaves out a model paused for maintenance', () => {
    const r = cheapestRuns(live);
    const paused = new Set(models.filter((m) => m.name === r.video!.name).map((m) => m.slug));
    expect(cheapestRuns(live, paused).video!.name).not.toBe(r.video!.name);
  });
});
