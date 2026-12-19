import { describe, expect, it } from 'vitest';
import { replicateInput } from '@/lib/server/gen/inputs';
import type { GenRequest, Route } from '@/lib/server/gen/types';
import { quote, modelBase, CREDIT_USD, toolSchemas } from '@/config/pricing';
import { getModel } from '@/lib/catalog/models';
import { routes } from '@/lib/catalog/routes';
import { SONG_MODEL, SONG_LYRICS_MAX, SONG_DIALECTS, SONG_TEMPLATES } from '@/lib/songs/catalog';

const free = { planId: 'free', planMaxResolution: '720p', planBoostIncluded: false } as const;
const req = (params: Record<string, unknown>): GenRequest => ({ generationId: 'g', tool: 'audio.song', model: SONG_MODEL, kind: 'audio', prompt: 'Khaleeji pop, oud, 100 bpm', params, inputs: [] });
const route: Route = { model: SONG_MODEL, provider: 'replicate', providerModel: 'minimax/music-2.6', providerModelWithImage: null, priority: 0, versioned: false };

describe('songs studio', () => {
  it('model is catalogued, routed to Replicate, priced, and starts off', () => {
    const m = getModel(SONG_MODEL)!;
    expect(m.kind).toBe('audio');
    expect(m.enabled).toBe(true); // real Arabic song passed 2026-12-19;
    expect(routes.some((r) => r.model === SONG_MODEL && r.provider === 'replicate')).toBe(true);
    expect(modelBase[SONG_MODEL]?.real).toBe(true);
  });

  it('one song costs 23 ✦ and credits are ≥ 2.5× the $0.15 provider cost', () => {
    const q = quote('audio.song', { model: SONG_MODEL, lyrics: '[Verse]\nيا هلا' }, free as never);
    expect(q.total).toBe(23);
    expect(q.providerUsd).toBeCloseTo(0.15);
    expect(q.total * CREDIT_USD).toBeGreaterThanOrEqual(0.15 * 2.5 - 1e-9);
  });

  it('lyrics are limited to the model limit', () => {
    const s = toolSchemas['audio.song'];
    expect(s.safeParse({ lyrics: 'x'.repeat(SONG_LYRICS_MAX) }).success).toBe(true);
    expect(s.safeParse({ lyrics: 'x'.repeat(SONG_LYRICS_MAX + 1) }).success).toBe(false);
  });

  it('maps lyrics, or instrumental when there are none', () => {
    expect(replicateInput(route, req({ lyrics: '[Chorus]\nسنة حلوة' }))).toMatchObject({ prompt: 'Khaleeji pop, oud, 100 bpm', lyrics: '[Chorus]\nسنة حلوة', output_format: 'mp3' });
    const inst = replicateInput(route, req({ lyrics: '', instrumental: true }));
    expect(inst).toMatchObject({ is_instrumental: true });
    expect(inst).not.toHaveProperty('lyrics');
  });

  it('has the Arabic dialects and occasions the studio offers', () => {
    expect(SONG_DIALECTS).toEqual(expect.arrayContaining(['gulf', 'egyptian', 'levantine', 'sudanese', 'msa']));
    expect(SONG_TEMPLATES).toEqual(expect.arrayContaining(['birthday', 'zaffa', 'sheila', 'kids', 'jingle']));
  });
});
