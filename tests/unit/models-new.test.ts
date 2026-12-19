import { describe, expect, it } from 'vitest';
import { replicateInput } from '@/lib/server/gen/inputs';
import type { GenRequest, Route } from '@/lib/server/gen/types';
import { quote, modelBase, CREDIT_USD } from '@/config/pricing';
import { models, durationsFor, getModel } from '@/lib/catalog/models';
import { routes } from '@/lib/catalog/routes';
import { allowedDurations } from '@/components/video/create-panel';

const ultimate = { planId: 'ultimate', planMaxResolution: '4K', planBoostIncluded: true } as const;
const pro = { planId: 'pro', planMaxResolution: '1080p', planBoostIncluded: true } as const;
const vreq = (model: string, params: Record<string, unknown>, inputs: GenRequest['inputs'] = []): GenRequest => ({
  generationId: 'g', tool: 'video.create', model, kind: 'video', prompt: 'a fruit box opens', params, inputs,
});
const ireq = (model: string, params: Record<string, unknown>, inputs: GenRequest['inputs'] = []): GenRequest => ({
  generationId: 'g', tool: 'image.create', model, kind: 'image', prompt: 'a poster', params, inputs,
});
const route = (model: string): Route => {
  const r = routes.find((x) => x.model === model && x.provider === 'replicate')!;
  return { model, provider: 'replicate', providerModel: r.providerModel, providerModelWithImage: null, priority: 0, versioned: false };
};
const START = { kind: 'image' as const, url: 'https://x/start.png', label: 'start' };
const END = { kind: 'image' as const, url: 'https://x/end.png', label: 'end' };
const EL = { kind: 'image' as const, url: 'https://x/el.png', label: 'element1' };

const NEW = ['nano-banana-3', 'flux-3-1', 'kling-image-4', 'ideogram-4-6', 'gpt-image-2-6', 'veo-3-1', 'veo-3-1-fast', 'veo-3-1-lite', 'kling-4-5', 'omni-1-2', 'minimax-h3', 'minimax-h3-lite', 'happywan', 'wan-3'];

describe('newest-generation models', () => {
  it('every new model has a catalog entry, a Replicate route, a price for each resolution, and starts off', () => {
    for (const slug of NEW) {
      const m = getModel(slug)!;
      expect(m, slug).toBeTruthy();
      if (slug === 'veo-3-1-lite') expect(m.enabled, slug).toBe(false); // refused by Replicate (not public): stays off
      if (['omni-1-2', 'minimax-h3', 'happywan', 'wan-3'].includes(slug)) expect(m.enabled, slug).toBe(true); // real test passed 2026-12-19
      expect(routes.some((r) => r.model === slug && r.provider === 'replicate'), slug).toBe(true);
      const p = modelBase[slug];
      expect(p?.real, slug).toBe(true);
      for (const r of m.resolutions) expect(p.res?.[r], `${slug} ${r}`).toBeTruthy();
    }
  });

  it('credits are ≥ 2.5× the provider cost at the cheapest credit we sell', () => {
    for (const slug of NEW) {
      for (const [k, v] of Object.entries(modelBase[slug].res ?? {})) {
        expect(v.perUnit * CREDIT_USD, `${slug} ${k}`).toBeGreaterThanOrEqual(v.providerUsdPerUnit * 2.5 - 1e-9);
      }
    }
  });

  it('Veo 3.1 bills sound separately and maps frames, duration and audio', () => {
    const withSound = quote('video.create', { model: 'veo-3-1', duration: 4, resolution: '720p', sound: true }, pro as never);
    const silent = quote('video.create', { model: 'veo-3-1', duration: 4, resolution: '720p', sound: false }, pro as never);
    expect(withSound.total).toBe(61 * 4);
    expect(silent.total).toBe(31 * 4);
    expect(withSound.providerUsd).toBeCloseTo(1.6);
    const a = replicateInput(route('veo-3-1'), vreq('veo-3-1', { duration: 6, resolution: '720p', aspectRatio: '9:16', sound: true }, [START, END]));
    expect(a).toMatchObject({ image: START.url, last_frame: END.url, duration: 6, generate_audio: true, aspect_ratio: '9:16', resolution: '720p' });
    const lite = replicateInput(route('veo-3-1-lite'), vreq('veo-3-1-lite', { duration: 8, resolution: '1080p', sound: true }, [START]));
    expect(lite).not.toHaveProperty('generate_audio');
    expect(lite).not.toHaveProperty('last_frame');
  });

  it('an end frame without a start frame is never sent', () => {
    for (const slug of ['veo-3-1', 'kling-4-5', 'omni-1-2', 'minimax-h3', 'happywan']) {
      const out = JSON.stringify(replicateInput(route(slug), vreq(slug, { duration: 5, resolution: getModel(slug)!.resolutions[0] }, [END])));
      expect(out, slug).not.toContain(END.url);
    }
  });

  it('per-model field names follow the probed schemas', () => {
    expect(replicateInput(route('kling-4-5'), vreq('kling-4-5', { duration: 10, resolution: '1080p' }, [START, END]))).toMatchObject({ start_image: START.url, end_image: END.url, duration: 10, resolution: '1080p' });
    expect(replicateInput(route('omni-1-2'), vreq('omni-1-2', { duration: 15, resolution: '4K' }, [START, END, EL]))).toMatchObject({ image: START.url, resolution: '4k', reference_images: [EL.url] });
    expect(replicateInput(route('omni-1-2'), vreq('omni-1-2', { duration: 15, resolution: '4K' }, [START, END]))).not.toHaveProperty('last_frame');
    expect(replicateInput(route('minimax-h3'), vreq('minimax-h3', { duration: 5, resolution: '2K' }, [START]))).toMatchObject({ first_frame_image: START.url, resolution: '2K', ratio: 'adaptive' });
    expect(replicateInput(route('minimax-h3-lite'), vreq('minimax-h3-lite', { duration: 5, resolution: '768p' }))).toMatchObject({ resolution: '768P' });
    expect(replicateInput(route('happywan'), vreq('happywan', { duration: 5, resolution: '480p', sound: true }, [START, EL]))).toMatchObject({ first_frame_image: START.url, generate_audio: true });
    expect(replicateInput(route('happywan'), vreq('happywan', { duration: 5, resolution: '480p' }, [START, EL]))).not.toHaveProperty('reference_images');
    expect(replicateInput(route('wan-3'), vreq('wan-3', { duration: 5, resolution: '480p' }, [START]))).toMatchObject({ image: START.url, resolution: '480p' });
    expect(replicateInput(route('nano-banana-3'), ireq('nano-banana-3', { resolution: '2K', aspectRatio: '4:5' }))).toMatchObject({ resolution: '2K', aspect_ratio: '4:5' });
    expect(replicateInput(route('flux-3-1'), ireq('flux-3-1', { resolution: '4K' }, [START]))).toMatchObject({ mode: 'quality', resolution: '4k', aspect_ratio: 'match_first_image', images: [START.url] });
    expect(replicateInput(route('kling-image-4'), ireq('kling-image-4', { resolution: '4K', numImages: 9 }))).toMatchObject({ resolution: '4k', num_images: 4 });
    expect(replicateInput(route('ideogram-4-6'), ireq('ideogram-4-6', { resolution: '4K', aspectRatio: '9:16' }))).toMatchObject({ size: '2880x5120', quality: 'medium' });
    const gpt = replicateInput(route('gpt-image-2-6'), ireq('gpt-image-2-6', { aspectRatio: '16:9' }));
    expect(gpt).toMatchObject({ quality: 'medium', aspect_ratio: '16:9' });
    expect(gpt).not.toHaveProperty('openai_api_key');
  });

  it('image models with per-resolution prices quote by resolution', () => {
    expect(quote('image.create', { model: 'flux-3-1', resolution: '4K', numImages: 1 }, ultimate as never).total).toBe(43);
    expect(quote('image.create', { model: 'nano-banana-3', resolution: '2K', numImages: 1 }, pro as never).total).toBe(8);
    expect(quote('image.create', { model: 'kling-image-4', resolution: '2K', numImages: 3 }, pro as never).total).toBe(30);
    expect(() => quote('image.create', { model: 'kling-image-4', resolution: '1K', numImages: 1 }, pro as never)).toThrow();
    expect(quote('image.create', { model: 'flux-schnell', resolution: '1K', numImages: 2 }, pro as never).total).toBe(2);
  });

  it('the studio offers only the durations the model accepts (Veo 1080p is 8 s)', () => {
    const veo = getModel('veo-3-1')!;
    expect(allowedDurations(veo, '720p')).toEqual([4, 6, 8]);
    expect(allowedDurations(veo, '1080p')).toEqual([8]);
    expect(durationsFor(getModel('seedance-1-lite')!, '720p')).toEqual([5, 10]);
    for (const m of models.filter((x) => x.kind === 'video' && !x.comingSoon)) {
      for (const r of m.resolutions) for (const d of allowedDurations(m, r)) {
        expect(() => quote('video.create', { model: m.slug, duration: d, resolution: r }, ultimate as never), `${m.slug} ${r} ${d}`).not.toThrow();
      }
    }
  });
});
