import { describe, expect, it } from 'vitest';
import { replicateInput } from '@/lib/server/gen/inputs';
import { quote } from '@/config/pricing';
import { defaultPriceTable } from '@/config/price-table';
import type { GenRequest, Route } from '@/lib/server/gen/types';

const route = (model: string): Route => ({ model, provider: 'replicate', providerModel: `x/${model}`, providerModelWithImage: null, priority: 1, versioned: false });
const req = (model: string, params: Record<string, unknown>, inputs: GenRequest['inputs']): GenRequest => ({
  generationId: 'g1', tool: 'edit.image', model, kind: 'image', prompt: '', params, inputs,
});

describe('face enhance reaches Real-ESRGAN only when the switch is on', () => {
  const img = [{ kind: 'image' as const, url: 'https://x/a.jpg' }];
  it('on → face_enhance true', () => {
    expect(replicateInput(route('real-esrgan'), req('real-esrgan', { scale: 4, faceEnhance: true }, img)).face_enhance).toBe(true);
  });
  it('off or missing → false', () => {
    expect(replicateInput(route('real-esrgan'), req('real-esrgan', { scale: 2, faceEnhance: false }, img)).face_enhance).toBe(false);
    expect(replicateInput(route('real-esrgan'), req('real-esrgan', { scale: 2 }, img)).face_enhance).toBe(false);
  });
});

describe('Wan Animate: character image + motion clip', () => {
  it('maps both inputs and keeps 720', () => {
    const r = replicateInput(route('wan-animate'), {
      ...req('wan-animate', { duration: 5 }, [{ kind: 'image', url: 'https://x/c.jpg' }, { kind: 'video', url: 'https://x/m.mp4' }]),
      tool: 'video.motion', kind: 'video',
    });
    expect(r).toMatchObject({ character_image: 'https://x/c.jpg', video: 'https://x/m.mp4', resolution: '720' });
  });
  it('price ≥ 2.5× the provider ceiling at the lowest credit price', () => {
    const q = quote('video.motion', { model: 'wan-animate', duration: 5, resolution: '720p' }, { planId: 'pro', planMaxResolution: '4K', planBoostIncluded: false }, defaultPriceTable);
    expect(q.total).toBe(160);
    expect((q.total * 199) / 12000 / q.providerUsd).toBeGreaterThanOrEqual(2.5);
  });
});
