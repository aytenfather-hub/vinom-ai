import { describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
import { signedExpiry, stableSignedUrls } from '@/lib/api/stable-urls';
import { needsPoster, posterPathFor, posterTime } from '@/lib/server/gen/poster';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** An R2 presigned link as lib/server/storage/r2.ts makes it (aws4fetch, signQuery). */
const amzDate = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const r2url = (key: string, signedAtMs: number, sig = 'a') =>
  `https://acc.r2.cloudflarestorage.com/vinom/generations/${key}?X-Amz-Expires=3600&X-Amz-Date=${amzDate(signedAtMs)}&X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Credential=k&X-Amz-SignedHeaders=host&X-Amz-Signature=${sig}`;

describe('History: R2 video links stay the same while a generation runs (no black flash)', () => {
  const t0 = Date.now();
  it('reads the expiry of an R2 presigned link', () => {
    const at = Math.floor(t0 / 1000) * 1000;
    expect(signedExpiry(r2url('u/g/0.mp4', at))).toBe(at + 3600_000);
  });

  it('keeps the old R2 link and the same card object when the poll brings a newly signed one', () => {
    const old = { items: [{ id: 'g1', status: 'succeeded', outputs: [{ url: r2url('u/g1/0.mp4', t0, 'a'), thumbUrl: r2url('u/g1/0.poster.jpg', t0, 'b') }] }], total: 1 };
    const next = {
      items: [
        { id: 'g2', status: 'running', outputs: [] },
        { id: 'g1', status: 'succeeded', outputs: [{ url: r2url('u/g1/0.mp4', t0 + 3000, 'c'), thumbUrl: r2url('u/g1/0.poster.jpg', t0 + 3000, 'd') }] },
      ],
      total: 2,
    };
    const out = stableSignedUrls(old, next) as typeof next;
    expect(out.items[1]).toBe(old.items[0]);
    expect(out.items[1].outputs[0].url).toBe(old.items[0].outputs[0].url);
  });

  it('takes the new R2 link when the old one is about to expire', () => {
    const old = { o: [{ url: r2url('u/g1/0.mp4', t0 - 3590_000, 'a') }] };
    const fresh = r2url('u/g1/0.mp4', t0, 'z');
    expect((stableSignedUrls(old, { o: [{ url: fresh }] }) as typeof old).o[0].url).toBe(fresh);
  });

  it('never swaps links of different files', () => {
    const old = { a: r2url('u/1.mp4', t0) };
    const next = { a: r2url('u/2.mp4', t0 + 1000, 'x') };
    expect(stableSignedUrls(old, next)).toEqual(next);
  });
});

describe('Video posters', () => {
  it('sits next to its video, in the same storage', () => {
    expect(posterPathFor('r2:u/g/0.mp4')).toBe('r2:u/g/0.poster.jpg');
    expect(posterPathFor('u/g/1.webm')).toBe('u/g/1.poster.jpg');
    expect(posterPathFor('u/g.v2/0')).toBe('u/g.v2/0.poster.jpg');
  });
  it('is taken early but past a fade-in', () => {
    expect(posterTime(8)).toBe(1);
    expect(posterTime(2)).toBe(0.5);
    expect(posterTime(undefined)).toBe(0.5);
  });
  it('is made only for videos without one and without a failed try', () => {
    expect(needsPoster({ kind: 'video', path: 'r2:a.mp4' })).toBe(true);
    expect(needsPoster({ kind: 'video', path: 'r2:a.mp4', thumbPath: 'r2:a.poster.jpg' })).toBe(false);
    expect(needsPoster({ kind: 'video', path: 'r2:a.mp4', posterTried: true })).toBe(false);
    expect(needsPoster({ kind: 'image', path: 'a.png' })).toBe(false);
  });
  it('is signed and returned as thumbUrl, made when a video is stored, and backfilled by the sweep behind a switch', () => {
    const engine = readFileSync('lib/server/gen/engine.ts', 'utf8');
    expect(engine).toMatch(/o\.thumbPath \? signed\.get\(o\.thumbPath\)/);
    expect(engine).toMatch(/makePoster\(a\.path, files\[i\]\)/);
    expect(readFileSync('lib/server/ops/site-jobs.ts', 'utf8')).toMatch(/backfillPosters\(5\)/);
    expect(readFileSync('supabase/migrations/20261225010000_video_posters_flag.sql', 'utf8')).toMatch(/\('media\.video_posters', '[^']*', true, 100\)/);
  });
});

describe('Video posters: a real frame with ffmpeg', () => {
  it('makes a JPEG no larger than 960px from a real clip', async () => {
    const { videoPosterJpeg } = await import('@/lib/server/gen/poster');
    const { sniff } = await import('@/lib/server/media/sniff');
    const jpg = await videoPosterJpeg(new Uint8Array(readFileSync('public/samples/videos/vid-05.mp4')));
    const s = sniff(jpg);
    expect(s?.mime).toBe('image/jpeg');
    expect(Math.max(s?.width ?? 0, s?.height ?? 0)).toBeLessThanOrEqual(960);
    expect(jpg.byteLength).toBeGreaterThan(2000);
  }, 30_000);
});

describe('poster backfill query', () => {
  it('filters jsonb outputs with a JSON string, not a JS array (which becomes {[object Object]})', () => {
    const src = readFileSync(join(process.cwd(), 'lib/server/gen/poster.ts'), 'utf8');
    expect(src).toContain(".contains('outputs', JSON.stringify([{ kind: 'video' }]))");
    expect(src).not.toMatch(/\.contains\('outputs', \[/);
  });
});
