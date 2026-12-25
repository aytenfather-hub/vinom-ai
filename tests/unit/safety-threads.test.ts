import { describe, expect, it, vi } from 'vitest';
import { spawnSync } from 'node:child_process';
import { copyFileSync, chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';

vi.mock('server-only', () => ({}));
vi.mock('@/lib/supabase/admin', () => ({ createServiceClient: () => ({}) }));
import { frameGrabArgs } from '@/lib/server/gen/safety';
import { MAX_TRIES, rescanVerdict } from '@/lib/server/gen/safety-rescan';
import { ffmpegPath } from '@/lib/server/compose/ffmpeg';

/**
 * 22–25 Dec 2026: no video could be safety-checked on Hostinger. The host allows a process only a few threads and
 * ffmpeg's defaults (a thread per CPU for the decoder, the scaler and the MJPEG encoder) failed with
 * "ff_frame_thread_encoder_init failed". Frames are now made single-threaded. This runs the real ffmpeg binary the
 * server uses under a tight thread limit (as an unprivileged user, so the limit applies) to prove it.
 */
describe('video frame for the safety check and the poster', () => {
  it('asks ffmpeg for one thread for input, filters and output', () => {
    const a = frameGrabArgs('in.mp4', 'out.jpg', 1, 768, 4);
    expect(a.filter((x, i) => x === '-threads' && a[i + 1] === '1')).toHaveLength(2);
    expect(a.indexOf('-threads')).toBeLessThan(a.indexOf('-i')); // decoder
    expect(a.lastIndexOf('-threads')).toBeGreaterThan(a.indexOf('-i')); // encoder
    expect(a[a.indexOf('-filter_threads') + 1]).toBe('1');
    expect(a.slice(-2)).toEqual(['-y', 'out.jpg']);
  });

  const canLimit = process.getuid?.() === 0 && spawnSync('setpriv', ['--version']).status === 0;
  it.skipIf(!canLimit)('works under a thread limit where the old ffmpeg defaults fail', () => {
    const dir = mkdtempSync('/var/tmp/vinom-threads-');
    try {
      chmodSync(dir, 0o777);
      const bin = join(dir, 'ffmpeg');
      copyFileSync(ffmpegPath(), bin);
      chmodSync(bin, 0o755);
      copyFileSync(join(process.cwd(), 'public/samples/videos/vid-05.mp4'), join(dir, 'in.mp4'));
      chmodSync(join(dir, 'in.mp4'), 0o644);
      const run = (args: string[], limit: number) => spawnSync('setpriv', ['--reuid=65534', '--regid=65534', '--clear-groups', 'bash', '-c', `ulimit -u ${limit}; exec "$0" "$@"`, bin, ...args], { encoding: 'utf8' });
      const out = join(dir, 'f.jpg');
      const old = ['-hide_banner', '-loglevel', 'error', '-ss', '1.00', '-i', join(dir, 'in.mp4'), '-frames:v', '1', '-vf', 'scale=768:768:force_original_aspect_ratio=decrease', '-q:v', '4', '-y', out];
      const before = run(old, 8);
      expect(before.status).not.toBe(0); // the outage, reproduced
      const after = run(frameGrabArgs(join(dir, 'in.mp4'), out, 1, 768, 4), 4);
      expect(after.status, after.stderr).toBe(0);
      expect(existsSync(out) && statSync(out).size).toBeGreaterThan(2000);
      expect(readFileSync(out).subarray(0, 2).toString('hex')).toBe('ffd8'); // a JPEG
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('re-check queue for the files that were missed', () => {
  it('clean, blocked, retry and give up', () => {
    expect(rescanVerdict({ explicit: false, minor_sexual: false }, 0)).toBe('clean');
    expect(rescanVerdict({ explicit: true, minor_sexual: false }, 0)).toBe('blocked');
    expect(rescanVerdict({ explicit: false, minor_sexual: true }, 0)).toBe('blocked');
    expect(rescanVerdict(null, 0)).toBe('retry');
    expect(rescanVerdict(null, MAX_TRIES - 1)).toBe('failed');
  });

  it('the migration queues every video result and video upload since the check started, service-only, with both switches on', () => {
    const sql = readFileSync(join(process.cwd(), 'supabase/migrations/20261225020000_safety_fail_closed_rescan.sql'), 'utf8');
    expect(sql).toMatch(/'safety\.fail_closed'[^;]*true, 100/);
    expect(sql).toMatch(/'safety\.rescan'[^;]*true, 100/);
    expect(sql).toMatch(/enable row level security/);
    expect(sql).not.toMatch(/create policy/i);
    expect(sql).toMatch(/finished_at >= '2026-12-22'[^;]*o->>'kind' = 'video'/);
    expect(sql).toMatch(/source = 'upload' and a\.kind = 'video'/);
    expect(sql).not.toMatch(/\b(drop|delete|truncate)\b/i);
  });

  it('the site sweep runs the re-check, and a blocked file is hidden, never erased', () => {
    expect(readFileSync(join(process.cwd(), 'lib/server/ops/site-jobs.ts'), 'utf8')).toMatch(/rescanMissed\(3\)/);
    const src = readFileSync(join(process.cwd(), 'lib/server/gen/safety-rescan.ts'), 'utf8');
    expect(src).toMatch(/deleted_at: now/);
    expect(src).toMatch(/trashed_at: now/);
    expect(src).not.toMatch(/removeObjects|\.delete\(/);
  });
});
