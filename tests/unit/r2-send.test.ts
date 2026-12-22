import { afterEach, describe, expect, it, vi } from 'vitest';
import { R2 } from '@/lib/server/storage/r2';

/**
 * Regression (live, 22 Dec 2026): uploads from inside a Next.js route reached R2 as a chunked stream with no
 * Content-Length (R2 answers 411) because a ready-made Request was handed to the patched global fetch. The body must
 * go to fetch as plain bytes with a URL string, so the length is always known.
 */
describe('R2 requests send their bytes directly', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('PUT passes a URL string and the Uint8Array body to fetch (never a Request), signed', async () => {
    const seen: { input: unknown; init?: RequestInit }[] = [];
    vi.stubGlobal('fetch', vi.fn(async (input: unknown, init?: RequestInit) => { seen.push({ input, init }); return new Response(null, { status: 200 }); }));
    const r2 = new R2({ endpoint: 'https://acct.r2.cloudflarestorage.com', bucket: 'vinom', accessKeyId: 'AKIDTEST', secretAccessKey: 'secret-test', publicUrl: null });
    const body = new Uint8Array(3000).fill(1);
    await r2.put('generations/u1/g1/0.webp', body, 'image/webp', { sha256: 'abc' });
    expect(seen).toHaveLength(1);
    expect(typeof seen[0].input).toBe('string');
    expect(seen[0].input).not.toBeInstanceOf(Request);
    expect(seen[0].init?.method).toBe('PUT');
    expect(seen[0].init?.body).toBe(body);
    const h = new Headers(seen[0].init?.headers);
    expect(h.get('authorization')).toMatch(/^AWS4-HMAC-SHA256 /);
    expect(h.get('content-type')).toBe('image/webp');
    expect(h.get('x-amz-meta-sha256')).toBe('abc');
  });
  it('retries a 5xx twice, then gives the answer back (the caller falls back to Supabase)', async () => {
    const f = vi.fn(async () => new Response(null, { status: 503 }));
    vi.stubGlobal('fetch', f);
    const r2 = new R2({ endpoint: 'https://acct.r2.cloudflarestorage.com', bucket: 'vinom', accessKeyId: 'AKIDTEST', secretAccessKey: 'secret-test', publicUrl: null });
    await expect(r2.put('k', new Uint8Array(4), 'image/png')).rejects.toThrow('r2_put_503');
    expect(f).toHaveBeenCalledTimes(3);
  });
});
