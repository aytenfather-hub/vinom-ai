import { describe, expect, it } from 'vitest';
import { maskSvg, outpaintCanvas, renderMaskPng, strokesSchema } from '@/lib/server/gen/mask';
import { replicateInput } from '@/lib/server/gen/inputs';
import { quote } from '@/config/pricing';
import { defaultPriceTable } from '@/config/price-table';
import type { GenRequest, Route } from '@/lib/server/gen/types';

const route = (model: string): Route => ({ model, provider: 'replicate', providerModel: `x/${model}`, providerModelWithImage: null, priority: 1, versioned: false });
const CTX = { planId: 'pro', planMaxResolution: '4K', planBoostIncluded: false } as const;
const margin = (credits: number, usd: number) => (credits * 199) / 12000 / usd;

describe('inpaint mask', () => {
  it('draws white strokes on black at the image size', async () => {
    const strokes = strokesSchema.parse([{ size: 0.2, points: [[0.25, 0.5], [0.75, 0.5]] }]);
    expect(maskSvg(strokes, 400, 200)).toContain('width="400" height="200"');
    const { png, coverage } = await renderMaskPng(strokes, 400, 200);
    const sharp = (await import('sharp')).default;
    const m = await sharp(png).metadata();
    expect([m.width, m.height]).toEqual([400, 200]);
    expect(coverage).toBeGreaterThan(10);
    expect(coverage).toBeLessThan(60);
  });
  it('an eraser stroke takes area back', async () => {
    const a = await renderMaskPng(strokesSchema.parse([{ size: 0.3, points: [[0.2, 0.5], [0.8, 0.5]] }]), 300, 300);
    const b = await renderMaskPng(strokesSchema.parse([{ size: 0.3, points: [[0.2, 0.5], [0.8, 0.5]] }, { size: 0.3, erase: true, points: [[0.5, 0.5]] }]), 300, 300);
    expect(b.coverage).toBeLessThan(a.coverage);
  });
  it('rejects no strokes', () => expect(strokesSchema.safeParse([]).success).toBe(false));
});

describe('outpaint canvas', () => {
  it('square image → 16:9 canvas that holds it, grown by the amount, centred', () => {
    const c = outpaintCanvas(1000, 1000, '16:9', 1.4, 'all');
    expect(c.canvas[0] / c.canvas[1]).toBeCloseTo(16 / 9, 2);
    expect(c.canvas[1]).toBeGreaterThanOrEqual(1400);
    expect(c.location[0]).toBe(Math.round((c.canvas[0] - 1000) / 2));
  });
  it('direction "left" puts the image on the right edge', () => {
    const c = outpaintCanvas(1600, 900, '16:9', 1.5, 'left');
    expect(c.location[0] + c.size[0]).toBe(c.canvas[0]);
  });
  it('never more than 5000 px a side', () => {
    const c = outpaintCanvas(4000, 3000, '21:9', 2, 'all');
    expect(Math.max(...c.canvas)).toBeLessThanOrEqual(5000);
    expect(c.size[0]).toBeLessThan(4000);
  });
});

describe('providers and prices', () => {
  const req = (model: string, params: Record<string, unknown>, inputs: GenRequest['inputs'], prompt = ''): GenRequest => ({ generationId: 'g', tool: 'edit.image', model, kind: 'image', prompt, params, inputs });
  it('FLUX Fill gets the image and the server mask', () => {
    const r = replicateInput(route('flux-fill-pro'), req('flux-fill-pro', {}, [{ kind: 'image', url: 'https://x/a.jpg' }, { kind: 'image', url: 'https://x/m.png', label: 'mask' }], 'a red vase'));
    expect(r).toMatchObject({ image: 'https://x/a.jpg', mask: 'https://x/m.png', prompt: 'a red vase' });
  });
  it('Bria Expand gets the canvas', () => {
    const r = replicateInput(route('bria-expand'), req('bria-expand', { canvas: [1778, 1000], imageSize: [1000, 1000], imageLocation: [389, 0] }, [{ kind: 'image', url: 'https://x/a.jpg' }]));
    expect(r).toMatchObject({ aspect_ratio: 'none', canvas_size: [1778, 1000], original_image_location: [389, 0] });
  });
  it('inpaint and outpaint keep ≥ 2.5×', () => {
    for (const tool of ['inpaint', 'outpaint']) {
      const q = quote('edit.image', { tool, scale: 1 }, CTX, defaultPriceTable);
      expect(margin(q.total, q.providerUsd)).toBeGreaterThanOrEqual(2.5);
    }
  });
});
