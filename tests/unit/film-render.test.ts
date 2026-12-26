import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { readFileSync as readSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  blackArgs, blackShare, cleanCardText, escapeMarkup, filmCardArgs, filmFinalArgs, filmFrame, filmProblems, filmShotArgs,
  parseBlack, planLength, sceneFades,
} from '@/lib/server/compose/film-args';
import { concatList } from '@/lib/server/compose/ad-args';
import { parseProbe, probe, runFfmpeg } from '@/lib/server/compose/ffmpeg';
import { stagingOnlyAllowed } from '@/lib/server/staging-only';


describe('film render: arguments (pure)', () => {
  it('the frame follows the sharpest shot, capped at 1080, even numbers', () => {
    expect(filmFrame('16:9', [{ w: 864, h: 480 }])).toEqual({ w: 854, h: 480 });
    expect(filmFrame('16:9', [{ w: 864, h: 480 }, { w: 1280, h: 720 }])).toEqual({ w: 1280, h: 720 });
    expect(filmFrame('9:16', [{ w: 480, h: 864 }])).toEqual({ w: 480, h: 854 });
    expect(filmFrame('21:9', [{ w: 3840, h: 1646 }])).toEqual({ w: 2520, h: 1080 });
    expect(filmFrame('16:9', [])).toEqual({ w: 640, h: 360 });
  });

  it('scene fades: first shot of a scene fades in, last fades out; joined shots inside stay cuts', () => {
    expect(sceneFades([3, 1], true)).toEqual([
      { fadeIn: true, fadeOut: false }, { fadeIn: false, fadeOut: false }, { fadeIn: false, fadeOut: true },
      { fadeIn: true, fadeOut: true },
    ]);
    expect(sceneFades([2], false).every((f) => !f.fadeIn && !f.fadeOut)).toBe(true);
  });

  it('a shot without sound gets silence; with sound it keeps its own; both encode H.264 + AAC 48k stereo', () => {
    const silent = filmShotArgs({ file: 'a.mp4', sec: 5.04, srcW: 864, srcH: 480, audio: false, fadeIn: true }, { w: 854, h: 480 }, 'o.mp4');
    const j = silent.join(' ');
    expect(j).toContain('anullsrc=channel_layout=stereo:sample_rate=48000');
    expect(j).toContain('fade=t=in:st=0:d=0.4:color=black');
    expect(j).not.toContain('fade=t=out');
    expect(j).toContain('-c:v libx264');
    expect(j).toContain('-c:a aac');
    expect(j).toContain('-ar 48000');
    expect(silent).toContain('151'); // 5.04 s × 30 fps frames
    const loud = filmShotArgs({ file: 'a.mp4', sec: 5, srcW: 1280, srcH: 720, audio: true, fadeOut: true }, { w: 1280, h: 720 }, 'o.mp4').join(' ');
    expect(loud).toContain('[0:a]atrim=0:5');
    expect(loud).toContain('afade=t=out:st=4.6:d=0.4');
    expect(loud).not.toContain('anullsrc');
  });

  it('cards are a still frame with fades and silence; the join copies the picture', () => {
    const c = filmCardArgs('t.png', { w: 854, h: 480 }, 3, 'c.mp4').join(' ');
    expect(c).toContain('-loop 1');
    expect(c).toContain('fade=t=out:st=2.5:d=0.5');
    expect(filmFinalArgs('l.txt', 'f.mp4').join(' ')).toContain('-c:v copy');
    expect(filmFinalArgs('l.txt', 'f.mp4').join(' ')).toContain('+faststart');
  });

  it('blackdetect log → black share of a shot', () => {
    const log = '[blackdetect @ 0x1] black_start:0 black_end:4.8 black_duration:4.8\n[blackdetect @ 0x1] black_start:4.9 black_end:5 black_duration:0.1';
    const runs = parseBlack(log);
    expect(runs).toHaveLength(2);
    expect(blackShare(runs, 5)).toBeCloseTo(0.98, 2);
    expect(blackShare([], 5)).toBe(0);
    expect(blackArgs('x.mp4').join(' ')).toContain('blackdetect=d=0.4:pix_th=0.05');
  });

  it('checks: wrong length, size, a missing piece, no sound track, too large', () => {
    const pieces = [{ kind: 'title' as const, sec: 3 }, { kind: 'shot' as const, label: '1.1', sec: 5 }];
    expect(planLength(pieces)).toBe(8);
    const good = { pieces, made: 2, probed: { sec: 8.02, w: 854, h: 480, audio: true }, frame: { w: 854, h: 480 }, bytes: 10, maxBytes: 100 };
    expect(filmProblems(good)).toEqual([]);
    expect(filmProblems({ ...good, made: 1 })).toContain('missing_piece');
    expect(filmProblems({ ...good, probed: { ...good.probed, sec: 6 } })).toContain('wrong_length');
    expect(filmProblems({ ...good, probed: { ...good.probed, w: 640 } })).toContain('wrong_size');
    expect(filmProblems({ ...good, probed: { ...good.probed, audio: false } })).toContain('no_audio_track');
    expect(filmProblems({ ...good, bytes: 101 })).toContain('too_large');
  });

  it('card text: control and direction marks removed, 60 characters max, markup escaped', () => {
    expect(cleanCardText('  شجرة\u202e الحديقة\n')).toBe('شجرة الحديقة');
    expect(cleanCardText('x'.repeat(90))).toHaveLength(60);
    expect(escapeMarkup('<b>A & B</b>')).toBe('&lt;b&gt;A &amp; B&lt;/b&gt;');
  });

  it('probe reads whether a file has sound', () => {
    expect(parseProbe('Duration: 00:00:05.04\n Stream #0:0: Video: h264, yuv420p, 864x480\n Stream #0:1: Audio: aac, 48000 Hz').audio).toBe(true);
    expect(parseProbe('Duration: 00:00:05.04\n Stream #0:0: Video: h264, yuv420p, 864x480').audio).toBe(false);
  });
});

describe('staging-only routes (writer check): never on the live site', () => {
  const keep = { ...process.env };
  const set = (env: Record<string, string | undefined>) => { for (const [k, v] of Object.entries(env)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; } };
  afterAll(() => { process.env = keep; });
  const real = { NEXT_PUBLIC_DATA_MODE: 'supabase', NEXT_PUBLIC_SUPABASE_URL: 'https://x.supabase.co', NEXT_PUBLIC_SUPABASE_ANON_KEY: 'k', SUPABASE_SERVICE_ROLE_KEY: 'k', NEXT_PUBLIC_DEMO_MODE: 'false' };
  const req = (host: string) => new Request(`https://${host}/api/ops/writer-check`, { headers: { host } });

  it('open on staging (APP_ENV=staging, staging address)', () => {
    set({ ...real, APP_ENV: 'staging', NEXT_PUBLIC_SITE_URL: 'https://open-deepskyblue-dolphin-04.hostingersite.com' });
    expect(stagingOnlyAllowed(req('open-deepskyblue-dolphin-04.hostingersite.com'))).toBe(true);
  });
  it('closed when APP_ENV=production (the live site)', () => {
    set({ ...real, APP_ENV: 'production', NEXT_PUBLIC_SITE_URL: 'https://vinomai.com' });
    expect(stagingOnlyAllowed(req('vinomai.com'))).toBe(false);
  });
  it('closed on a live address even if APP_ENV were wrongly "staging"', () => {
    set({ ...real, APP_ENV: 'staging', NEXT_PUBLIC_SITE_URL: 'https://vinomai.com' });
    expect(stagingOnlyAllowed(req('vinomai.com'))).toBe(false);
    set({ ...real, APP_ENV: 'staging', NEXT_PUBLIC_SITE_URL: 'https://open-deepskyblue-dolphin-04.hostingersite.com' });
    for (const h of ['vinomai.com', 'www.vinomai.com', 'poetic-lemonchiffon-rail-50.hostingersite.com']) expect(stagingOnlyAllowed(req(h))).toBe(false);
  });
  it('closed with APP_ENV unset', () => {
    set({ ...real, APP_ENV: undefined, NEXT_PUBLIC_SITE_URL: 'https://open-deepskyblue-dolphin-04.hostingersite.com' });
    expect(stagingOnlyAllowed(req('open-deepskyblue-dolphin-04.hostingersite.com'))).toBe(false);
  });
  it('the writer-check route uses the guard before anything else', () => {
    const src = readSync('app/api/ops/writer-check/route.ts', 'utf8');
    const body = src.slice(src.indexOf('export async function POST'));
    expect(body.split('\n').slice(1, 3).join('\n')).toContain('if (!stagingOnlyAllowed(req)) return fail(404');
    expect(src).not.toContain("appEnv() !== 'staging'");
  });
});

describe('film render: a real join with the bundled ffmpeg', () => {
  let dir = '';
  beforeAll(async () => { dir = await mkdtemp(join(tmpdir(), 'film-render-test-')); });
  afterAll(async () => { await rm(dir, { recursive: true, force: true }); });

  it('title card + silent shot + shot with sound + end card → one checked MP4 of the right length', async () => {
    // two test shots: a 480p silent one (like Seedance 1 Lite drafts) and a 720p one with a tone
    const a = join(dir, 'a.mp4');
    const b = join(dir, 'b.mp4');
    await runFfmpeg(['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=864x480:rate=24:duration=2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', a]);
    await runFfmpeg(['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc=size=1280x720:rate=30:duration=2', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', b]);
    const pa = await probe(a);
    const pb = await probe(b);
    expect(pa.audio).toBe(false);
    expect(pb.audio).toBe(true);
    const frame = filmFrame('16:9', [pa, pb]);
    expect(frame).toEqual({ w: 1280, h: 720 });

    const sharp = (await import('sharp')).default;
    const png = join(dir, 'card.png');
    await writeFile(png, await sharp({ create: { width: frame.w, height: frame.h, channels: 3, background: '#050505' } }).png().toBuffer());
    const segs = [join(dir, 's0.mp4'), join(dir, 's1.mp4'), join(dir, 's2.mp4'), join(dir, 's3.mp4')];
    await runFfmpeg(filmCardArgs(png, frame, 1.5, segs[0]));
    await runFfmpeg(filmShotArgs({ file: a, sec: pa.sec, srcW: pa.w, srcH: pa.h, audio: false, fadeIn: true }, frame, segs[1]));
    await runFfmpeg(filmShotArgs({ file: b, sec: pb.sec, srcW: pb.w, srcH: pb.h, audio: true, fadeOut: true }, frame, segs[2]));
    await runFfmpeg(filmCardArgs(png, frame, 1.5, segs[3]));
    const list = join(dir, 'l.txt');
    await writeFile(list, concatList(segs));
    const out = join(dir, 'film.mp4');
    await runFfmpeg(filmFinalArgs(list, out));
    const p = await probe(out);
    const pieces = [{ kind: 'title' as const, sec: 1.5 }, { kind: 'shot' as const, label: '1.1', sec: pa.sec }, { kind: 'shot' as const, label: '1.2', sec: pb.sec }, { kind: 'end' as const, sec: 1.5 }];
    expect(filmProblems({ pieces, made: 4, probed: p, frame, bytes: readSync(out).byteLength, maxBytes: 48 * 1024 * 1024 })).toEqual([]);
    expect(p.sec).toBeGreaterThan(6.5);
    expect(p.sec).toBeLessThan(7.5);
  }, 120_000);

  it('a black shot is caught', async () => {
    const k = join(dir, 'k.mp4');
    await runFfmpeg(['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=black:size=640x360:rate=24:duration=2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', k]);
    const share = blackShare(parseBlack(await runFfmpeg(blackArgs(k))), 2);
    expect(share).toBeGreaterThanOrEqual(0.9);
    const ok = join(dir, 'a.mp4');
    expect(blackShare(parseBlack(await runFfmpeg(blackArgs(ok))), 2)).toBeLessThan(0.1);
  }, 60_000);
});
