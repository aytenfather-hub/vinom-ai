import { describe, expect, it } from 'vitest';
import { quote } from '@/config/pricing';
import { models } from '@/lib/catalog/models';
import { filmShotAsVideo } from '@/lib/film-shot';
import { shotParams, SHOT_DURATIONS } from '@/components/film/types';

const CTX = { planId: 'pro', planMaxResolution: '4K', planBoostIncluded: true } as const;
const VIDEO = models.filter((m) => m.kind === 'video' && !m.comingSoon && m.slug !== 'wan-animate');

describe('film shot runs as an ordinary video at the price shown', () => {
  it('film.shot and video.create cost the same for every model, resolution and length', () => {
    let n = 0;
    for (const m of VIDEO) for (const res of m.resolutions.filter((r) => ['720p', '1080p', '4K'].includes(r))) for (const d of (m.durations ?? []).filter((x) => (SHOT_DURATIONS as readonly number[]).includes(x))) {
      const sp = shotParams({ duration: d }, { model: m.slug, resolution: res as '720p', aspectRatio: '16:9' });
      const shot = quote('film.shot', sp, CTX).total;
      const body = filmShotAsVideo({ tool: 'film.shot', prompt: 'x', params: { ...sp, aspectRatio: '16:9' } });
      expect(quote(body.tool as 'video.create', body.params, CTX).total, `${m.slug} ${res} ${d}s`).toBe(shot);
      n++;
    }
    expect(n).toBeGreaterThan(20);
  });
  it('the keyframe becomes the start frame; an aspect the model lacks falls back', () => {
    const b = filmShotAsVideo({ tool: 'film.shot', prompt: 'x', params: { model: 'seedance-1-lite', duration: 5, resolution: '720p', aspectRatio: '21:9' }, inputs: [{ kind: 'image', url: 'asset:1', label: 'keyframe' }] });
    expect(b.tool).toBe('video.create');
    expect(b.inputs).toEqual([{ kind: 'image', url: 'asset:1', label: 'start' }]);
    expect((b.params as Record<string, unknown>).sound).toBe(true);
    expect(models.find((m) => m.slug === 'seedance-1-lite')!.aspectRatios).toContain(b.params.aspectRatio);
  });
});
