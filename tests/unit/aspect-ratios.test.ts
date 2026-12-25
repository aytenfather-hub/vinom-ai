import { describe, expect, it, vi } from 'vitest';
import { getModel, models } from '@/lib/catalog/models';
import { replicateInput } from '@/lib/server/gen/inputs';
import type { GenRequest, Route } from '@/lib/server/gen/types';

vi.mock('@/lib/api/catalog', () => ({ modelAvailable: (_c: unknown, _s: string, d: boolean) => d, modelHidden: () => false, useCatalog: () => ({ data: undefined }), useFeature: () => true }));
import { FOLLOWS_START_FRAME, modelsFor } from '@/components/video/ratio-hint';

/**
 * The ratios each model shows must be ones its provider really takes. These enums were read from the provider's
 * own input schema on 25 Dec 2026 (Replicate API GET /v1/models/<owner>/<name> → latest_version.openapi_schema,
 * the aspect_ratio / ratio enum). If a provider changes its schema, update the enum here and the catalog with it.
 */
const PROVIDER: Record<string, { field: string; values: string[] } | null> = {
  'flux-schnell': { field: 'aspect_ratio', values: ['1:1', '16:9', '21:9', '3:2', '2:3', '4:5', '5:4', '3:4', '4:3', '9:16', '9:21'] },
  'flux-dev': { field: 'aspect_ratio', values: ['1:1', '16:9', '21:9', '3:2', '2:3', '4:5', '5:4', '3:4', '4:3', '9:16', '9:21'] },
  'flux-1-1-pro': { field: 'aspect_ratio', values: ['custom', '1:1', '16:9', '3:2', '2:3', '4:5', '5:4', '9:16', '3:4', '4:3'] },
  'flux-kontext-pro': { field: 'aspect_ratio', values: ['match_input_image', '1:1', '16:9', '9:16', '4:3', '3:4', '3:2', '2:3', '4:5', '5:4', '21:9', '9:21', '2:1', '1:2'] },
  'seedream-4': { field: 'aspect_ratio', values: ['match_input_image', '1:1', '4:3', '3:4', '16:9', '9:16', '3:2', '2:3', '21:9'] },
  'nano-banana': { field: 'aspect_ratio', values: ['match_input_image', '1:1', '2:3', '3:2', '3:4', '4:3', '4:5', '5:4', '9:16', '16:9', '21:9'] },
  'nano-banana-3': { field: 'aspect_ratio', values: ['match_input_image', '1:1', '2:3', '3:2', '3:4', '4:3', '4:5', '5:4', '9:16', '16:9', '21:9'] },
  'flux-3-1': { field: 'aspect_ratio', values: ['auto', 'match_first_image', '21:9', '2:1', '16:9', '3:2', '7:5', '4:3', '5:4', '1:1', '4:5', '3:4', '5:7', '2:3', '9:16', '1:2', '9:21'] },
  'kling-image-4': { field: 'aspect_ratio', values: ['auto', '1:1', '16:9', '9:16', '4:3', '3:4', '3:2', '2:3', '21:9'] },
  'gpt-image-2-6': { field: 'aspect_ratio', values: ['1:1', '3:2', '2:3', '4:3', '3:4', '16:9', '9:16', 'auto'] },
  'seedance-1-lite': { field: 'aspect_ratio', values: ['16:9', '4:3', '1:1', '3:4', '9:16', '21:9', '9:21'] },
  'seedance-1-pro': { field: 'aspect_ratio', values: ['16:9', '4:3', '1:1', '3:4', '9:16', '21:9', '9:21'] },
  'kling-2-5-turbo': { field: 'aspect_ratio', values: ['16:9', '9:16', '1:1'] },
  'veo-3-1': { field: 'aspect_ratio', values: ['16:9', '9:16'] },
  'veo-3-1-fast': { field: 'aspect_ratio', values: ['16:9', '9:16'] },
  'kling-4-5': { field: 'aspect_ratio', values: ['16:9', '9:16', '1:1', '21:9'] },
  'omni-1-2': { field: 'aspect_ratio', values: ['16:9', '9:16'] },
  'minimax-h3': { field: 'ratio', values: ['adaptive', '21:9', '16:9', '4:3', '1:1', '3:4', '9:16'] },
  'minimax-h3-lite': { field: 'ratio', values: ['21:9', '16:9', '4:3', '1:1', '3:4', '9:16'] },
  happywan: { field: 'aspect_ratio', values: ['adaptive', '21:9', '16:9', '4:3', '1:1', '3:4', '9:16'] },
  'wan-3': { field: 'aspect_ratio', values: ['adaptive', '16:9', '9:16', '1:1', '4:3', '3:4'] },
  'hailuo-02': null, // no ratio setting at all
  'wan-animate': null, // the shape follows the input video
};

const route = (model: string): Route => ({ model, provider: 'replicate', providerModel: `x/${model}`, providerModelWithImage: null, priority: 1, versioned: false });
const req = (m: string, aspectRatio: string, withImage = false): GenRequest => ({
  generationId: 'g', tool: getModel(m)!.kind === 'video' ? 'video.create' : 'image.create', model: m, kind: getModel(m)!.kind, prompt: 'p',
  params: { aspectRatio, resolution: getModel(m)!.resolutions[0], duration: 5 },
  inputs: withImage ? [{ kind: 'image', url: 'https://x/in.jpg', label: 'start' }] : [],
});

describe('every ratio a model shows is one its provider takes, and it is the one sent', () => {
  for (const [slug, spec] of Object.entries(PROVIDER)) {
    const m = getModel(slug)!;
    const shown = m.aspectRatios.filter((r) => r !== 'auto');
    it(`${slug}: ${shown.join(' ') || '(no picker)'}`, () => {
      if (spec === null) {
        expect(shown.length).toBeLessThanOrEqual(1); // nothing to choose: at most the one shape it makes
        return;
      }
      for (const r of shown) {
        expect(spec.values, `${slug} shows ${r}`).toContain(r);
        const needsImage = m.capabilities.includes('image-to-image') && !m.capabilities.includes('text-to-image');
        const input = replicateInput(route(slug), req(slug, r, needsImage));
        expect(input[spec.field], `${slug} sends ${r}`).toBe(r);
      }
    });
  }
});

describe('Kontext (edits a photo): no size picked → same shape as the photo', () => {
  it('auto → match_input_image; a picked size is sent', () => {
    expect(replicateInput(route('flux-kontext-pro'), req('flux-kontext-pro', 'auto', true)).aspect_ratio).toBe('match_input_image');
    expect(replicateInput(route('flux-kontext-pro'), req('flux-kontext-pro', '4:5', true)).aspect_ratio).toBe('4:5');
    expect(getModel('flux-kontext-pro')!.aspectRatios[0]).toBe('auto');
  });
});

describe('Veo 3.1 hint: other models for 1:1 and the nearest to 4:5', () => {
  const veo = getModel('veo-3-1')!;
  it('Veo 3.1 shows only 16:9 and 9:16', () => expect(veo.aspectRatios).toEqual(['16:9', '9:16']));
  it('suggests enabled models that really make 1:1 (and can take a start frame when one is set)', () => {
    const alts = modelsFor('1:1', veo, { needsImage: true });
    expect(alts.length).toBeGreaterThan(0);
    for (const m of alts) {
      expect(m.aspectRatios).toContain('1:1');
      expect(m.capabilities).toContain('image-to-video');
      expect(FOLLOWS_START_FRAME.has(m.slug), m.slug).toBe(false);
      // and the adapter really sends 1:1 with the start frame
      const spec = PROVIDER[m.slug];
      if (spec) expect(replicateInput(route(m.slug), req(m.slug, '1:1', true))[spec.field], m.slug).toBe('1:1');
      expect(m.enabled && !m.supersededBy && m.slug !== 'veo-3-1').toBe(true);
    }
  });
  it('the models that follow the start frame really do (so they are not suggested then)', () => {
    for (const slug of FOLLOWS_START_FRAME) expect(replicateInput(route(slug), req(slug, '1:1', true))[PROVIDER[slug]!.field], slug).toBe('adaptive');
  });
  it('no video model claims 4:5; 3:4 is offered instead, only by models whose provider takes it', () => {
    expect(models.filter((m) => m.kind === 'video' && m.aspectRatios.includes('4:5'))).toEqual([]);
    for (const m of modelsFor('3:4', veo, { needsImage: false, limit: 20 })) {
      const spec = PROVIDER[m.slug];
      if (spec) expect(spec.values, m.slug).toContain('3:4');
      else expect(['seedance-2-6']).not.toContain(m.slug); // unverified fal models never offer 3:4
    }
  });
});
