import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
import { chargedPart, type EstimatePart } from '@/lib/film-estimate';
import { filmPatchSchema } from '@/lib/server/film';

const part = (resolution: string, perShot: number[]): EstimatePart => ({ resolution, perShot, credits: perShot.reduce((a, b) => a + b, 0) });
const ids = ['a', 'b', 'c', 'd', 'e', 'f'];

describe('cost plan charges only the shots the queue sends', () => {
  it('a draft skips a shot already made (any model or size): 6 shots, 1 made → 5 charged', () => {
    const c = chargedPart(part('480p', [15, 15, 15, 15, 15, 15]), ids, { a: { model: 'seedance-1-lite', resolution: '720p' } }, 'draft', 'seedance-1-lite');
    expect(c).toEqual({ credits: 75, n: 5, skipped: 1 });
  });
  it('a running shot is never charged again; a failed one (null) is', () => {
    const c = chargedPart(part('480p', [15, 15, 15, 15, 15, 15]), ids, { a: 'busy', b: null }, 'draft', 'x');
    expect(c).toEqual({ credits: 75, n: 5, skipped: 1 });
  });
  it('a final skips only shots made with the same model at the same size', () => {
    const made = { a: { model: 'm', resolution: '720p' }, b: { model: 'm', resolution: '480p' }, c: { model: 'other', resolution: '720p' } };
    expect(chargedPart(part('720p', [30, 30, 30, 30, 30, 30]), ids, made, 'final', 'm')).toEqual({ credits: 150, n: 5, skipped: 1 });
  });
  it('nothing left to make → 0 shots, 0 credits (the button is disabled)', () => {
    const made = Object.fromEntries(ids.map((i) => [i, { model: 'm', resolution: '720p' }]));
    expect(chargedPart(part('480p', [15, 15, 15, 15, 15, 15]), ids, made, 'draft', 'm')).toEqual({ credits: 0, n: 0, skipped: 6 });
  });
});

describe('start frame link size in the film save (data: images only in the demo)', () => {
  const big = 'data:image/jpeg;base64,' + 'A'.repeat(5000);
  const film = (keyframe: string) => ({ scenes: [{ id: 's1', title: 'S', shots: [{ id: 'h1', prompt: 'p', keyframe, camera: ['static'], duration: 5, characters: [] }] }] });
  afterEach(() => { vi.unstubAllEnvs(); });

  it('demo mode accepts a long data: image', () => {
    vi.stubEnv('NEXT_PUBLIC_DEMO_MODE', 'true');
    expect(filmPatchSchema.safeParse(film(big)).success).toBe(true);
  });
  it('real mode (Supabase set) refuses it: links stay ≤ 2048', () => {
    vi.stubEnv('NEXT_PUBLIC_DEMO_MODE', 'false');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'pk_test');
    const r = filmPatchSchema.safeParse(film(big));
    expect(r.success).toBe(false);
    expect(filmPatchSchema.safeParse(film('https://cdn.example.com/a.jpg')).success).toBe(true);
  });
  it('production without Supabase env also counts as real and refuses it', () => {
    vi.stubEnv('NEXT_PUBLIC_DEMO_MODE', '');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '');
    vi.stubEnv('NODE_ENV', 'production');
    expect(filmPatchSchema.safeParse(film(big)).success).toBe(false);
  });
  it('even in the demo, a long string that is not a data: image is refused', () => {
    vi.stubEnv('NEXT_PUBLIC_DEMO_MODE', 'true');
    expect(filmPatchSchema.safeParse(film('https://x.com/' + 'a'.repeat(3000))).success).toBe(false);
  });
});
