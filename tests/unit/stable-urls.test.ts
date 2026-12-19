import { describe, expect, it } from 'vitest';
import { signedExpiry, stableSignedUrls } from '@/lib/api/stable-urls';

const jwt = (exp: number, n = 0) => `h.${Buffer.from(JSON.stringify({ exp, n })).toString('base64url')}.s`;
const url = (path: string, expSec: number, n = 0) => `https://x.supabase.co/storage/v1/object/sign/generations/${path}?token=${jwt(expSec, n)}`;
const now = Math.floor(Date.now() / 1000);

describe('stableSignedUrls', () => {
  it('reads the token expiry', () => {
    expect(signedExpiry(url('a.mp4', now + 3600))).toBe((now + 3600) * 1000);
    expect(signedExpiry('https://example.com/a.png')).toBe(0);
  });

  it('keeps the old link and the same objects for unchanged results while a new one is running', () => {
    const old = { items: [{ id: 'g1', status: 'succeeded', outputs: [{ url: url('u/g1/0.mp4', now + 3600) }] }], total: 1 };
    const next = {
      items: [
        { id: 'g2', status: 'running', outputs: [] },
        { id: 'g1', status: 'succeeded', outputs: [{ url: url('u/g1/0.mp4', now + 3700, 1) }] },
      ],
      total: 2,
    };
    const out = stableSignedUrls(old, next) as typeof next;
    expect(out.items[1]).toBe(old.items[0]); // same reference → memoized card does not re-render
    expect(out.items[1].outputs[0].url).toBe(old.items[0].outputs[0].url);
    expect(out.total).toBe(2);
  });

  it('takes the new link when the old one is about to expire', () => {
    const old = { outputs: [{ url: url('u/g1/0.png', now + 60) }] };
    const fresh = url('u/g1/0.png', now + 3600, 2);
    const out = stableSignedUrls(old, { outputs: [{ url: fresh }] }) as { outputs: { url: string }[] };
    expect(out.outputs[0].url).toBe(fresh);
  });

  it('never mixes up different files and leaves plain links alone', () => {
    const old = { a: url('u/1.png', now + 3600), b: 'https://cdn/x.png?v=1' };
    const next = { a: url('u/2.png', now + 3600), b: 'https://cdn/x.png?v=2' };
    expect(stableSignedUrls(old, next)).toEqual(next);
  });
});
