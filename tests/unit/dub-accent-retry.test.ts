import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('@/lib/env', () => ({ serverSecret: () => 'test-key' }));

import { dubVideo } from '@/lib/server/gen/elevenlabs';
import type { GenRequest } from '@/lib/server/gen/types';

const req = (targetLang: string) =>
  ({ generationId: 'g-0123456789abcdef', inputs: [{ kind: 'video', url: 'https://example.test/v.mp4' }], params: { targetLang, sourceLang: 'auto', voiceGuard: true } }) as unknown as GenRequest;

/** A stand-in ElevenLabs: refuses any dialect hint as an unsupported pair, then dubs. Records each create form. */
function fakeEleven() {
  const creates: Record<string, string>[] = [];
  const fetchMock = vi.fn(async (url: string, init: RequestInit) => {
    const path = new URL(url).pathname;
    if (path.endsWith('/dubbing') && init.method === 'POST') {
      const f = init.body as FormData;
      creates.push(Object.fromEntries([...f.entries()].map(([k, v]) => [k, String(v)])));
      if (f.get('target_accent')) return new Response(JSON.stringify({ detail: { status: 'unsupported_language_accent_pair', message: 'not supported' } }), { status: 422 });
      return Response.json({ dubbing_id: 'd1', expected_duration_sec: 1 });
    }
    if (init.method === 'DELETE') return new Response('{}');
    if (path.includes('/audio/')) return new Response(new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112]), { headers: { 'content-type': 'video/mp4' } });
    return Response.json({ status: 'dubbed' });
  });
  vi.stubGlobal('fetch', fetchMock);
  return creates;
}

describe('dub dialect hint: a refused pair never fails the dub', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

  it('retries once without target_accent, keeps the rest of the request, and stops sending the refused hint', async () => {
    vi.useFakeTimers();
    const creates = fakeEleven();
    const p = dubVideo(req('ar-gulf'));
    await vi.advanceTimersByTimeAsync(6000);
    const out = await p;
    expect(out.bytes.length).toBe(8);
    expect(creates).toHaveLength(2);
    expect(creates[0].target_accent).toMatch(/Gulf/);
    expect(creates[1].target_accent).toBeUndefined();
    expect(creates[1]).toMatchObject({ target_lang: 'ar', disable_voice_cloning: 'false', source_url: 'https://example.test/v.mp4' });

    // next Gulf dub in the same process: no wasted refused request
    const p2 = dubVideo(req('ar-gulf'));
    await vi.advanceTimersByTimeAsync(6000);
    await p2;
    expect(creates).toHaveLength(3);
    expect(creates[2].target_accent).toBeUndefined();
  });
});
