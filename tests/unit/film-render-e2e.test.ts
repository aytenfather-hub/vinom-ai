import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fakeSupabase } from './fake-supabase';

/**
 * The whole «اجمع الفيلم» path as the server runs it (runRender: download, black check, title card, shots with the
 * narrator's words burnt in, end card, join, mix, loudness, checks, store), on a film shaped like the one that failed
 * on staging in Dec 2026: 2 scenes × 3 shots of 5 s, 30 s of music, two narrator lines (4.6 s and 6.1 s) with the
 * same Arabic words, subtitles on, a title and «النهاية». Only the database and the file store are stand-ins.
 *
 * To run it under a host's thread cap like Hostinger's: FFMPEG_PATH=<a wrapper that puts ffmpeg in a pids cgroup>.
 */

let fake: ReturnType<typeof fakeSupabase>;
const store = new Map<string, Uint8Array>();
vi.mock('@/lib/supabase/admin', () => ({ createServiceClient: () => fake.client }));
vi.mock('@/lib/server/storage', () => ({
  R2_PREFIX: 'r2:',
  getObject: async (_b: string, p: string) => store.get(p) ?? null,
  putObject: async (_b: string, p: string, bytes: Uint8Array) => { store.set(p, bytes); return p; },
}));

const { runFilmRenderForTest } = await import('@/lib/server/film-render');
const { ffmpegPath, probe } = await import('@/lib/server/compose/ffmpeg');

const USER = '1c058ba8-0000-4000-8000-000000000001';
const PROJECT = '5a8414b1-0000-4000-8000-000000000002';
const LINE_1 = 'في صباح هادي، زرع الجد شجرته الأولى في قلب الصحراء.';
const LINE_2 = 'وبعد سنين، صارت الشجرة واحة خضراء تحكي قصة صبره.';
let dir = '';

const ff = (...args: string[]) => execFileSync(ffmpegPath(), ['-y', '-hide_banner', '-loglevel', 'error', ...args], { stdio: 'pipe' });
const shot = (i: number) => {
  const f = join(dir, `shot-${i}.mp4`);
  ff('-threads', '1', '-f', 'lavfi', '-i', `testsrc=size=854x480:rate=24:duration=5`, '-f', 'lavfi', '-i', `sine=frequency=${200 + i * 40}:duration=5`,
    '-filter_threads', '1', '-c:v', 'libx264', '-preset', 'ultrafast', '-threads', '1', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', f);
  return new Uint8Array(readFileSync(f));
};
// a voice-like line: bursts of tone with gaps, as long as the real one
const line = (name: string, sec: number) => {
  const f = join(dir, `${name}.mp3`);
  ff('-f', 'lavfi', '-i', `sine=frequency=520:duration=${sec}`, '-af', "volume='if(lt(mod(t,0.5),0.35),1,0)':eval=frame", '-c:a', 'libmp3lame', '-b:a', '128k', f);
  return new Uint8Array(readFileSync(f));
};

function seed(opts: { audio: boolean; title: boolean; end: boolean; missingShot?: boolean }) {
  store.clear();
  const gens: Record<string, unknown>[] = [];
  const scenes = [0, 1].map((sc) => ({
    id: sc === 0 ? 'scn_my3oa8ngd9921' : 'scn_my3oa8nghqzsw', title: sc === 0 ? '1. غرسة الأمل' : '2. واحة تكبر',
    shots: [0, 1, 2].map((k) => {
      const n = sc * 3 + k;
      const path = `${USER}/gen/shot-${n}.mp4`;
      if (!(opts.missingShot && n === 4)) store.set(path, shots[n]);
      gens.push({ id: `gen-shot-${n}`, user_id: USER, status: 'succeeded', outputs: [{ path }] });
      return { id: `shot-${n}`, prompt: 'x', duration: 5, genId: `gen-shot-${n}` };
    }),
  }));
  store.set(`${USER}/gen/music.mp3`, music); gens.push({ id: 'gen-music', user_id: USER, status: 'succeeded', outputs: [{ path: `${USER}/gen/music.mp3` }] });
  store.set(`${USER}/gen/line-1.mp3`, line1); gens.push({ id: 'gen-line-1', user_id: USER, status: 'succeeded', outputs: [{ path: `${USER}/gen/line-1.mp3` }] });
  store.set(`${USER}/gen/line-2.mp3`, line2); gens.push({ id: 'gen-line-2', user_id: USER, status: 'succeeded', outputs: [{ path: `${USER}/gen/line-2.mp3` }] });
  const data = {
    scenes, settings: { model: 'kling-2-5-turbo', resolution: '480p', aspectRatio: '16:9' },
    audio: {
      music: { prompt: 'Instrumental warm, cinematic, drama film score, soft strings and piano, gentle build, no vocals', genId: 'gen-music' },
      lines: { scn_my3oa8ngd9921: { text: LINE_1, genId: 'gen-line-1' }, scn_my3oa8nghqzsw: { text: LINE_2, genId: 'gen-line-2' } },
    },
  };
  fake = fakeSupabase({
    projects: [{ id: PROJECT, user_id: USER, name: 'رجل عجوز يزرع شجرة صغيرة في', kind: 'film', data }],
    generations: gens,
    film_renders: [{ id: 'render-1', user_id: USER, project_id: PROJECT, status: 'queued', options: { title: opts.title, titleText: 'رجل عجوز يزرع شجرة صغيرة في', end: opts.end, endText: 'النهاية', fades: true, locale: 'ar', audio: opts.audio } }],
    assets: [], film_render_failures: [],
  });
  return fake;
}

let shots: Uint8Array[] = [];
let music: Uint8Array, line1: Uint8Array, line2: Uint8Array;
beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'vinom-film-e2e-'));
  shots = [0, 1, 2, 3, 4, 5].map(shot);
  music = (() => { const f = join(dir, 'music.mp3'); ff('-f', 'lavfi', '-i', 'sine=frequency=220:duration=30', '-c:a', 'libmp3lame', '-b:a', '128k', f); return new Uint8Array(readFileSync(f)); })();
  line1 = line('line-1', 4.6);
  line2 = line('line-2', 6.1);
}, 180_000);
afterAll(() => { if (dir) rmSync(dir, { recursive: true, force: true }); });

describe('film join, end to end (the film that failed on staging)', () => {
  it('title + 6 shots + music + two narrator lines + Arabic subtitles + «النهاية» → one checked film', async () => {
    const f = seed({ audio: true, title: true, end: true });
    await runFilmRenderForTest('render-1');
    const row = f.tables.film_renders[0] as Record<string, unknown>;
    const fails = f.tables.film_render_failures;
    expect({ status: row.status, error: row.error, why: fails.map((x) => `${x.stage}: ${x.reason}`) }).toEqual({ status: 'done', error: null, why: [] });
    const checks = row.checks as Record<string, unknown>;
    expect(checks.music).toBe(true);
    expect(checks.lines).toBe(2);
    expect(checks.subtitles).toBe(true);
    expect(Math.abs(Number(checks.loudness) - -16)).toBeLessThanOrEqual(3);
    expect(checks.pieces).toBe(8); // title + 6 shots + end
    // the stored film plays: 3 s title + 6 × 5 s + 3 s end ≈ 36 s, with sound
    const out = join(dir, 'joined.mp4');
    writeFileSync(out, store.get(`${USER}/films/${PROJECT}/film.mp4`)!);
    const p = await probe(out);
    expect(p.audio).toBe(true);
    expect(p.sec).toBeGreaterThan(34);
    expect(p.sec).toBeLessThan(38);
    expect((f.tables.assets[0] as Record<string, unknown>).kind).toBe('video');
  }, 300_000);

  it('a failure keeps its real reason and stage for us, and the page gets only the code', async () => {
    const f = seed({ audio: true, title: true, end: true, missingShot: true });
    await runFilmRenderForTest('render-1');
    const row = f.tables.film_renders[0] as Record<string, unknown>;
    expect(row.status).toBe('failed');
    expect(row.error).toBe('shot_missing');
    expect(f.tables.film_render_failures).toHaveLength(1);
    const why = f.tables.film_render_failures[0] as Record<string, unknown>;
    expect(why).toMatchObject({ render_id: 'render-1', user_id: USER, project_id: PROJECT, code: 'shot_missing', stage: 'download:2.2' });
    expect(f.tables.assets).toHaveLength(0);
  }, 120_000);
});

describe('ffmpeg on a shared host: every input has its own thread cap', async () => {
  const a = await import('@/lib/server/compose/film-args');
  const frame = { w: 854, h: 480 };
  const subs = [0, 1, 2].map((i) => ({ png: `/s${i}.png`, from: i, to: i + 0.9 }));
  const capped = (args: string[]) => args.every((x, i) => x !== '-i' || args[i - 2] === '-threads' || args[i + 1]?.startsWith('anullsrc'));
  it.each([
    ['shot with three subtitle images', a.filmShotArgs({ file: '/a.mp4', sec: 5, srcW: 854, srcH: 480, audio: true, subs }, frame, '/o.mp4')],
    ['shot without sound', a.filmShotArgs({ file: '/a.mp4', sec: 5, srcW: 854, srcH: 480, audio: false, subs }, frame, '/o.mp4')],
    ['card', a.filmCardArgs('/t.png', frame, 3, '/o.mp4')],
    ['join', a.filmFinalArgs('/l.txt', '/o.mp4')],
    ['mix', a.filmMixArgs({ film: '/f.mp4', sec: 36, music: { file: '/m.mp3' }, lines: [{ file: '/1.mp3', at: 3.4 }, { file: '/2.mp3', at: 18.4 }], levels: { shots: 70, music: 40, voice: 100 } }, '/o.mp4')],
    ['black check', a.blackArgs('/a.mp4')],
    ['loudness', a.loudnessArgs('/a.mp4')],
  ])('%s', (_name, args) => {
    expect(capped(args)).toBe(true);
    if (args.includes('-filter_complex')) expect(args).toContain('-filter_complex_threads');
  });
  it('a host that refuses threads gets one more try with one thread', async () => {
    const { isHostShort } = await import('@/lib/server/film-render');
    expect(isHostShort(new Error('ffmpeg 1: Error while opening decoder for input stream #3:0 : Resource temporarily unavailable'))).toBe(true);
    expect(isHostShort(new Error('pthread_create failed: Resource temporarily unavailable'))).toBe(true);
    expect(isHostShort(new Error('ffmpeg 1: Invalid data found when processing input'))).toBe(false);
  });
});

describe('the join choices are saved with the film', () => {
  it('settings.join passes the save schema and keeps its values', async () => {
    const { filmPatchSchema } = await import('@/lib/server/film');
    const settings = { model: 'kling-2-5-turbo', resolution: '480p', aspectRatio: '16:9', join: { title: true, end: false, endText: 'تمت', fades: true } };
    const r = filmPatchSchema.safeParse({ settings });
    expect(r.success).toBe(true);
    expect(r.success && r.data.settings?.join).toEqual({ title: true, end: false, endText: 'تمت', fades: true });
    expect(filmPatchSchema.safeParse({ settings: { ...settings, join: { ...settings.join, endText: 'x'.repeat(61) } } }).success).toBe(false);
  });
});
