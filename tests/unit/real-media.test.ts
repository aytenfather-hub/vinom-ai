import { describe, it, expect, beforeAll } from 'vitest';
import manifest from '@/public/samples/manifest.json';
import map from '@/config/real-media.json';

describe('real media (flag ui.real_media)', () => {
  beforeAll(() => { process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co'; });
  it('every placeholder image, video and poster has a real file in site-media', () => {
    const table = map as Record<string, string>;
    for (const i of manifest.images) expect(table[i.file], i.file).toMatch(/^v1\/img-\d\d-s\.webp$/);
    for (const v of manifest.videos) {
      expect(table[v.file], v.file).toMatch(/^v1\/vid-\d\d-s\.mp4$/);
      expect(table[v.poster], v.poster).toMatch(/^v1\/vid-\d\d-poster-s\.webp$/);
    }
  });
  it('maps to the public bucket and leaves anything else alone', async () => {
    const { realMedia } = await import('@/lib/real-media');
    expect(realMedia('/samples/images/img-01.jpg')).toBe('https://example.supabase.co/storage/v1/object/public/site-media/v1/img-01-s.webp');
    expect(realMedia('https://x.test/a.png')).toBeNull();
    expect(realMedia(undefined)).toBeNull();
  });
});
