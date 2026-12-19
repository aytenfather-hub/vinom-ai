import { describe, expect, it } from 'vitest';
import { fitShot, reprice, startConversation, step, type AgentShot } from '@/lib/server/agent';
import { quote } from '@/config/pricing';
import { defaultPriceTable } from '@/config/price-table';

const shot = (model: string, duration: number, aspectRatio = '9:16'): AgentShot => ({
  id: 's1', n: 1, title: { en: 'x', ar: 'x' }, description: { en: 'x', ar: 'x' }, prompt: 'p', model, duration, aspectRatio, sound: true, cost: 0,
});
const free = { planId: 'free' as const, planMaxResolution: '1080p' as const, planBoostIncluded: false };
const realQuoter = (s: Parameters<Parameters<typeof reprice>[1] & object>[0]) =>
  quote('video.create', { model: s.model, duration: s.duration, resolution: s.resolution, aspectRatio: s.aspectRatio, sound: s.sound }, free, defaultPriceTable).total;

describe('AI Director shots fit their model', () => {
  it('uses the model’s own resolution and nearest length', () => {
    const k = shot('kling-2-5-turbo', 6);
    fitShot(k, true);
    expect(k).toMatchObject({ resolution: '1080p', duration: 5, sound: false });
    const h = shot('hailuo-02', 5);
    fitShot(h, false);
    expect(h).toMatchObject({ resolution: '720p', duration: 6 });
    const l = shot('seedance-1-lite', 5);
    fitShot(l, false);
    expect(l.resolution).toBe('720p');
  });

  it('every style gives a priced plan (never 0 ✦) for every length', () => {
    for (const style of ['cinematic', 'documentary', 'anime', 'commercial']) {
      for (const duration of ['15', '30', '60']) {
        const c = startConversation('u1', 'c1', 'A perfume ad in old Jeddah, vertical');
        expect(step(c, { conversationId: 'c1', choice: { group: 'duration', value: duration } }).ok).toBe(true);
        expect(step(c, { conversationId: 'c1', choice: { group: 'style', value: style } }).ok).toBe(true);
        reprice(c, realQuoter);
        expect(c.shots.length).toBeGreaterThan(0);
        for (const s of c.shots) expect(s.cost, `${style} ${duration} ${s.model}`).toBeGreaterThan(0);
        expect(c.totalCost).toBe(c.shots.reduce((a, s) => a + s.cost, 0));
      }
    }
  });
});
