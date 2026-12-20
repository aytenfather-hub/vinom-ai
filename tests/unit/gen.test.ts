import { describe, expect, it } from 'vitest';
import { extractUrls, falInput, maxImagesFor, NEEDS_IMAGE, replicateInput } from '@/lib/server/gen/inputs';
import { classifyHttp, ProviderError, type GenRequest, type Route } from '@/lib/server/gen/types';
import { sniff } from '@/lib/server/media/sniff';
import { ttsBody } from '@/lib/server/gen/elevenlabs';
import { bannedHit, claudeUsd, CLAUDE_MODEL, normalizeText } from '@/lib/server/gen/agents';

const req = (over: Partial<GenRequest> = {}): GenRequest => ({
  generationId: 'g1', tool: 'image.create', model: 'flux-schnell', kind: 'image', prompt: 'a red fox', params: {}, inputs: [], ...over,
});
const route = (over: Partial<Route> = {}): Route => ({
  model: 'flux-schnell', provider: 'replicate', providerModel: 'black-forest-labs/flux-schnell', providerModelWithImage: null, priority: 1, versioned: false, ...over,
});

describe('provider input mapping', () => {
  it('flux-schnell: clamps count, keeps a known ratio, falls back on unknown ones', () => {
    const a = replicateInput(route(), req({ params: { numImages: 9, aspectRatio: '16:9' } }));
    expect(a).toMatchObject({ prompt: 'a red fox', num_outputs: 4, aspect_ratio: '16:9', output_format: 'webp' });
    const b = replicateInput(route(), req({ params: { numImages: 0, aspectRatio: '7:5' } }));
    expect(b).toMatchObject({ num_outputs: 1, aspect_ratio: '1:1' });
  });

  it('seedance: duration, resolution and image-to-video', () => {
    const r = replicateInput(route({ model: 'seedance-1-lite' }), req({
      tool: 'video.create', model: 'seedance-1-lite', kind: 'video', params: { duration: 5, resolution: '480p', aspectRatio: '9:16' },
      inputs: [{ kind: 'image', url: 'https://x/y.png' }],
    }));
    expect(r).toMatchObject({ duration: 5, resolution: '480p', aspect_ratio: '9:16', image: 'https://x/y.png' });
  });

  it('unknown models are refused instead of guessed', () => {
    expect(() => replicateInput(route({ model: 'nope' }), req({ model: 'nope' }))).toThrow();
  });

  it('fal uses the image endpoint only when an image is attached', () => {
    const rt = route({ provider: 'fal', providerModel: 'fal-ai/flux/schnell', providerModelWithImage: 'fal-ai/flux/schnell/redux' });
    expect(falInput(rt, req()).endpoint).toBe('fal-ai/flux/schnell');
    const withImg = falInput(rt, req({ inputs: [{ kind: 'image', url: 'https://x/a.png' }], params: { aspectRatio: '9:16' } }));
    expect(withImg.endpoint).toBe('fal-ai/flux/schnell/redux');
    expect(withImg.input).toMatchObject({ image_url: 'https://x/a.png', image_size: 'portrait_16_9', enable_safety_checker: true });
  });

  it('fal edit with no size picked keeps the photo shape (no forced 1:1)', () => {
    const rt = route({ model: 'nano-banana', provider: 'fal', providerModel: 'fal-ai/nano-banana', providerModelWithImage: 'fal-ai/nano-banana/edit' });
    const edit = falInput(rt, req({ model: 'nano-banana', inputs: [{ kind: 'image', url: 'https://x/a.png' }] }));
    expect(edit.input).not.toHaveProperty('aspect_ratio');
    const picked = falInput(rt, req({ model: 'nano-banana', inputs: [{ kind: 'image', url: 'https://x/a.png' }], params: { aspectRatio: '9:16' } }));
    expect(picked.input).toMatchObject({ aspect_ratio: '9:16' });
    expect(falInput(rt, req({ model: 'nano-banana' })).input).toMatchObject({ aspect_ratio: '1:1' });
  });

  it('limits and image-only models', () => {
    expect(maxImagesFor('flux-schnell')).toBe(4);
    expect(maxImagesFor('seedream-4')).toBe(1);
    expect(NEEDS_IMAGE.has('real-esrgan')).toBe(true);
  });

  it('extracts result URLs from every provider shape, ignoring non-http values', () => {
    expect(extractUrls(['https://a/1.webp', 'https://a/2.webp'])).toEqual(['https://a/1.webp', 'https://a/2.webp']);
    expect(extractUrls({ images: [{ url: 'https://f/1.png' }] })).toEqual(['https://f/1.png']);
    expect(extractUrls({ video: { url: 'https://f/v.mp4' } })).toEqual(['https://f/v.mp4']);
    expect(extractUrls('data:image/png;base64,AAAA')).toEqual([]);
    expect(extractUrls(null)).toEqual([]);
  });
});

describe('provider error classification', () => {
  it('maps HTTP errors to fallback + cooldown decisions', () => {
    const nb = classifyHttp('replicate', 402, 'Insufficient credit');
    expect(nb.kind).toBe('no_balance');
    expect(nb.fallback).toBe(true);
    expect(nb.cooldownSec).toBe(1800);
    expect(classifyHttp('fal', 403, 'User is locked. Reason: Exhausted balance.').kind).toBe('no_balance');
    expect(classifyHttp('fal', 401, 'bad key').kind).toBe('unauthorized');
    const rl = classifyHttp('replicate', 429, 'slow down');
    expect(rl.kind).toBe('rate_limited');
    expect(rl.cooldownSec).toBe(60);
    expect(classifyHttp('replicate', 503, 'down').kind).toBe('unavailable');
    // Replicate's low-credit throttle is a short wait, not an empty account (no 30-minute cooldown)
    const thr = classifyHttp('replicate', 429, '{"detail":"Request was throttled. Your rate limit for creating predictions is reduced to 6 requests per minute with a burst of 1 requests while you have less than $5.0 in credit. Your rate limit resets in ~9s.","status":429,"retry_after":9}');
    expect(thr.kind).toBe('rate_limited');
    expect(thr.retryAfterSec).toBe(9);
    expect(thr.cooldownSec).toBe(9);
  });

  it('user-side errors do not fall back to another provider (no double charge)', () => {
    const bad = classifyHttp('replicate', 422, 'invalid aspect_ratio');
    expect(bad.kind).toBe('invalid_input');
    expect(bad.fallback).toBe(false);
    const nsfw = classifyHttp('replicate', 400, 'NSFW content detected');
    expect(nsfw.kind).toBe('content_refused');
    expect(nsfw.fallback).toBe(false);
    expect(new ProviderError('not_configured', 'fal', 'x').fallback).toBe(true);
  });
});

describe('magic-byte sniffing', () => {
  const pad = (b: number[]) => new Uint8Array([...b, ...new Array(40).fill(0)]);
  it('recognises images with dimensions', () => {
    const png = pad([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 4, 0, 0, 0, 2, 0]);
    expect(sniff(png)).toMatchObject({ kind: 'image', mime: 'image/png', width: 1024, height: 512 });
    const gif = pad([...'GIF89a'].map((c) => c.charCodeAt(0)).concat([0x40, 0x01, 0xf0, 0x00]));
    expect(sniff(gif)).toMatchObject({ mime: 'image/gif', width: 320, height: 240 });
  });
  it('recognises video and audio containers', () => {
    const mp4 = pad([0, 0, 0, 0x20, ...'ftypisom'].map((c) => (typeof c === 'string' ? c.charCodeAt(0) : c)));
    expect(sniff(mp4)).toMatchObject({ kind: 'video', mime: 'video/mp4' });
    const mp3 = pad([...'ID3'].map((c) => c.charCodeAt(0)).concat([4, 0, 0, 0, 0, 0, 0]));
    expect(sniff(mp3)).toMatchObject({ kind: 'audio', mime: 'audio/mpeg' });
    const wav = pad([...'RIFF'].map((c) => c.charCodeAt(0)).concat([0, 0, 0, 0], [...'WAVE'].map((c) => c.charCodeAt(0))));
    expect(sniff(wav)).toMatchObject({ kind: 'audio', mime: 'audio/wav' });
  });
  it('rejects scripts and unknown or tiny files', () => {
    expect(sniff(new TextEncoder().encode('<svg onload=alert(1)></svg>....'))).toBeNull();
    expect(sniff(new TextEncoder().encode('#!/bin/sh\nrm -rf /\n........'))).toBeNull();
    expect(sniff(new Uint8Array([0x89, 0x50]))).toBeNull();
  });
});

describe('ElevenLabs request body', () => {
  const r = (providerModel: string) => route({ model: 'x', provider: 'elevenlabs', providerModel });
  it('Flash: language code, clamped speed, continuous stability', () => {
    const b = ttsBody(r('eleven_flash_v2_5'), req({ tool: 'audio.tts', kind: 'audio', prompt: 'مرحبا', params: { language: 'ar-SA', speed: 3, stability: 37 } }));
    expect(b).toMatchObject({ model_id: 'eleven_flash_v2_5', language_code: 'ar', text: 'مرحبا' });
    expect(b.voice_settings.speed).toBe(1.2);
    expect(b.voice_settings.stability).toBeCloseTo(0.37);
  });
  it('v3: no language code, stability snapped to 0 / 0.5 / 1', () => {
    const b = ttsBody(r('eleven_v3'), req({ tool: 'audio.tts', kind: 'audio', params: { language: 'en', stability: 80, speed: 0.2 } }));
    expect(b).not.toHaveProperty('language_code');
    expect(b.voice_settings.stability).toBe(1);
    expect(b.voice_settings.speed).toBe(0.7);
  });
});

describe('agents: cost and banned words', () => {
  it('prices Claude Haiku 5.5 at $0.10 / $0.50 per million tokens', () => {
    expect(CLAUDE_MODEL).toBe('claude-haiku-5-5');
    expect(claudeUsd({ input_tokens: 1_000_000, output_tokens: 0 })).toBeCloseTo(0.1);
    expect(claudeUsd({ input_tokens: 0, output_tokens: 1_000_000 })).toBeCloseTo(0.5);
    expect(claudeUsd({ input_tokens: 600, output_tokens: 200 })).toBeCloseTo(0.00016);
  });
  it('matches Arabic words through diacritics, tatweel and letter variants', () => {
    expect(normalizeText('إِسْلامـــيّة')).toBe(normalizeText('اسلاميه'));
    expect(bannedHit('صورة مُسـيئة جداً', ['مسيئه'])).toBe('مسيئه');
    expect(bannedHit('A BadWord here', ['badword'])).toBe('badword');
    expect(bannedHit('clean prompt', ['badword'])).toBeNull();
  });
});
