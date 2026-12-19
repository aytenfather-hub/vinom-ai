import { describe, expect, it } from 'vitest';
import { replicateInput } from '@/lib/server/gen/inputs';
import type { GenRequest, Route } from '@/lib/server/gen/types';
import { blockedMessage, moderationContext } from '@/lib/server/gen/agents';
import { ratioLabel } from '@/lib/ratio';

const REF = [{ kind: 'image' as const, url: 'https://x/me.jpg' }];
const req = (model: string, params: Record<string, unknown>, inputs = REF): GenRequest => ({
  generationId: 'g1', tool: 'image.create', model, kind: 'image', prompt: 'keep the same face, new studio background', params, inputs,
});
const route = (model: string): Route => ({ model, provider: 'replicate', providerModel: `x/${model}`, providerModelWithImage: null, priority: 1, versioned: false });

describe('the size the user picked reaches the provider, also with a reference image', () => {
  // real case: generation e56aa47c — 9:16 · 2K with a reference came back 1817×2272 (4:5, the reference's shape)
  it('Nano Banana 3 sends 9:16 and 2K with a reference image', () => {
    const r = replicateInput(route('nano-banana-3'), req('nano-banana-3', { aspectRatio: '9:16', resolution: '2K' }));
    expect(r).toMatchObject({ aspect_ratio: '9:16', resolution: '2K', image_input: ['https://x/me.jpg'] });
  });
  it.each(['flux-3-1', 'nano-banana', 'seedream-4'])('%s sends the picked ratio with a reference image', (m) => {
    const r = replicateInput(route(m), req(m, { aspectRatio: '9:16', resolution: '1K' }));
    expect(r.aspect_ratio, m).toBe('9:16');
  });
  it('with a reference and no size asked for, the output still follows the reference', () => {
    expect(replicateInput(route('nano-banana-3'), req('nano-banana-3', { resolution: '2K' })).aspect_ratio).toBe('match_input_image');
    expect(replicateInput(route('flux-3-1'), req('flux-3-1', { resolution: '1K' })).aspect_ratio).toBe('match_first_image');
  });
  it('a picked size is never replaced by the reference shape', () => {
    for (const m of ['nano-banana-3', 'flux-3-1', 'nano-banana', 'seedream-4', 'kling-image-4']) {
      const r = replicateInput(route(m), req(m, { aspectRatio: '16:9', resolution: '2K' }));
      expect(String(r.aspect_ratio), m).not.toMatch(/match|auto/);
    }
  });
});

describe('caption shows the real file shape', () => {
  it('names the nearest common ratio', () => {
    expect(ratioLabel(1817, 2272)).toBe('4:5'); // what e56aa47c really was
    expect(ratioLabel(768, 1344)).toBe('9:16');
    expect(ratioLabel(1920, 1080)).toBe('16:9');
    expect(ratioLabel(1552, 1552)).toBe('1:1');
  });
  it('falls back to the plain ratio when nothing is close', () => {
    expect(ratioLabel(1000, 300)).toBe('3.33:1');
    expect(ratioLabel(300, 1000)).toBe('1:3.33');
  });
});

describe('moderation: own photo + same face', () => {
  it('tells the reviewer (from the server, not the user) which images are the user’s own', () => {
    expect(moderationContext({})).toBe('');
    const c = moderationContext({ ownImages: 1, ownUploads: 1 });
    expect(c).toContain('<context>');
    expect(c).toContain('uploaded by the user themself');
    expect(c).toContain('keep the face or identity');
    expect(moderationContext({ ownImages: 2, ownUploads: 0 })).not.toContain('uploaded');
  });
  it('a block always says why', () => {
    expect(blockedMessage({ allowed: false, reason: 'policy', category: 'real_person_sexual_or_deceptive' })).toMatch(/your own face/i);
    expect(blockedMessage({ allowed: false, reason: 'banned_word' })).toMatch(/blocked term/);
    expect(blockedMessage({ allowed: false, reason: 'policy', category: 'other' })).toMatch(/usage policy/);
    expect(blockedMessage({ allowed: true })).toBe('');
  });
});
