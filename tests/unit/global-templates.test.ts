import { describe, expect, it } from 'vitest';
import { miniApps, visibleApps } from '@/components/apps/catalog';
import { appJob } from '@/lib/catalog/app-recipes';
import { quote } from '@/config/pricing';
import { getModel } from '@/lib/catalog/models';

const CTX = { planId: 'pro', planMaxResolution: '1080p', planBoostIncluded: true } as const;
const v2 = miniApps.filter((a) => a.v2);

describe('global templates (Apps)', () => {
  it('has every template the plan asked for', () => {
    const slugs = v2.map((a) => a.slug);
    for (const s of ['earth-zoom', 'action-figure', 'photo-alive', 'product-ad-photo', 'ugc-ad', 'outfit-try-on', 'rotate-360', 'bullet-time', 'crash-zoom',
      'fx-explosion', 'fx-inflate', 'fx-anime', 'season-christmas', 'season-new-year', 'season-eid', 'season-valentines', 'season-halloween', 'season-lunar-new-year']) expect(slugs).toContain(s);
  });
  it('every runnable template builds a job the server prices with quote(), for every style', () => {
    for (const a of v2.filter((x) => !x.link)) {
      a.styles.forEach((st) => {
        const j = appJob(a.slug, st.en, 'test text');
        expect(j, a.slug).toBeTruthy();
        const m = getModel(j!.model)!;
        expect(m, `${a.slug} → ${j!.model}`).toBeTruthy();
        const params = j!.params as Record<string, unknown> & { duration?: number; resolution?: string; aspectRatio?: string };
        if (j!.tool === 'video.create') {
          expect(m.durations).toContain(params.duration);
          expect(m.resolutions).toContain(params.resolution);
          expect(m.aspectRatios).toContain(params.aspectRatio);
        }
        expect(quote(j!.tool, j!.params, CTX).total, a.slug).toBeGreaterThan(0);
        expect(j!.prompt.length).toBeGreaterThan(40);
      });
    }
  });
  it('has a real cover or a designed one, and its words in both languages', () => {
    for (const a of v2) {
      expect(!!a.cover || !!a.art, a.slug).toBe(true);
      expect(a.name.ar && a.name.en && a.tagline.ar && a.tagline.en).toBeTruthy();
    }
  });
  it('the switch hides them and keeps the older apps', () => {
    expect(visibleApps(false).some((a) => a.v2)).toBe(false);
    expect(visibleApps(false).length).toBe(miniApps.length - v2.length);
    expect(visibleApps(true).length).toBe(miniApps.length);
  });
});
