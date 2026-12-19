import { describe, expect, it } from 'vitest';
import { quote, CREDIT_USD, toolSchemas } from '@/config/pricing';
import { modelBase } from '@/config/price-table';
import { lipsyncProblem } from '@/lib/catalog/lipsync';
import { getModel } from '@/lib/catalog/models';
import { routes } from '@/lib/catalog/routes';
import { replicateInput } from '@/lib/server/gen/inputs';
import type { GenRequest, Route } from '@/lib/server/gen/types';

const free = { planId: 'free', planMaxResolution: '720p', planBoostIncluded: false } as const;

describe('lip-sync (Kling Lip-Sync)', () => {
  it('3 ✦ per second of video, ≥ 2.5× the official $0.014/s', () => {
    expect(quote('video.lipsync', { model: 'kling-lip-sync', duration: 4 }, free as never).total).toBe(12);
    expect(quote('video.lipsync', { model: 'kling-lip-sync', duration: 10 }, free as never).total).toBe(30);
    const b = modelBase['kling-lip-sync'];
    expect((b.perUnit * CREDIT_USD) / b.providerUsdPerUnit).toBeGreaterThanOrEqual(2.5);
    expect(toolSchemas['video.lipsync'].safeParse({ duration: 11 }).success).toBe(false);
  });
  it('is a utility (on after its real test), routed to the official Replicate model', () => {
    const m = getModel('kling-lip-sync')!;
    expect(m.enabled).toBe(true); // real lip-sync passed 2026-12-19
    expect(m.utility).toBe(true);
    expect(routes.find((r) => r.model === 'kling-lip-sync')?.providerModel).toBe('kwaivgi/kling-lip-sync');
  });
  it('sends the video and the voice with the field names of the official schema', () => {
    const req: GenRequest = {
      generationId: 'g', tool: 'video.lipsync', model: 'kling-lip-sync', kind: 'video', prompt: '', params: { duration: 4 },
      inputs: [{ kind: 'audio', url: 'https://x/voice.mp3' }, { kind: 'video', url: 'https://x/clip.mp4' }],
    };
    const route: Route = { model: 'kling-lip-sync', provider: 'replicate', providerModel: 'kwaivgi/kling-lip-sync', providerModelWithImage: null, priority: 0, versioned: false };
    expect(replicateInput(route, req)).toEqual({ video_url: 'https://x/clip.mp4', audio_file: 'https://x/voice.mp3' });
  });
  it('refuses files outside the provider limits before any charge', () => {
    const v = { sec: 4, width: 1280, height: 720, bytes: 5e6 };
    const a = { bytes: 80_000, mime: 'audio/mpeg' };
    expect(lipsyncProblem(v, a)).toBeNull();
    expect(lipsyncProblem({ ...v, sec: 1.5 }, a)).toMatch(/2 to 10/);
    expect(lipsyncProblem({ ...v, sec: 12 }, a)).toMatch(/2 to 10/);
    expect(lipsyncProblem({ ...v, width: 848, height: 480 }, a)).toMatch(/720p/);
    expect(lipsyncProblem({ ...v, bytes: 101 * 1024 * 1024 }, a)).toMatch(/100 MB/);
    expect(lipsyncProblem(v, { ...a, mime: 'audio/ogg' })).toMatch(/MP3/);
    expect(lipsyncProblem(v, { ...a, bytes: 6 * 1024 * 1024 })).toMatch(/5 MB/);
    expect(lipsyncProblem({ ...v, width: undefined, height: undefined }, a)).toBeNull();
  });
});
