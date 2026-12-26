import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { quote, ttsChars } from '@/config/pricing';
import {
  editSfx, filmLength, inSegment, lineFit, lineRequest, musicIdea, musicRequest, musicSeconds, placeLines, priceParams, sfxRequest, sfxSeconds, speechSeconds, subtitleChunks,
} from '@/lib/film-audio';
import { filmFinalArgs, filmFrame, filmMixArgs, filmShotArgs, LOUDNESS_TARGET, LOUDNESS_TOLERANCE, loudnessArgs, parseLoudness } from '@/lib/server/compose/film-args';
import { concatList } from '@/lib/server/compose/ad-args';
import { probe, runFfmpeg } from '@/lib/server/compose/ffmpeg';

const ctx = { planId: 'pro', planMaxResolution: '1080p', planBoostIncluded: false } as const;
/** what the engine does to a request before it prices it (lib/server/gen/engine.ts: trim, then chars from the text) */
const engineParams = (r: { tool: string; prompt: string; params: Record<string, unknown> }) => {
  const prompt = r.prompt.trim();
  return r.tool === 'audio.tts' ? { ...r.params, chars: ttsChars(prompt) } : { ...r.params };
};

describe('film sound: shown = charged', () => {
  it('a narrator line: the price the page shows is the price the engine charges (spaces, Arabic, long text)', () => {
    for (const text of ['  مرحبا بكم في القصة  ', 'A man plants a tree in the quiet garden.', 'ا'.repeat(399), '\n\n كلمة \n']) {
      for (const model of ['eleven-v3', 'eleven-flash-v2-5'] as const) {
        const r = lineRequest(text, 'vn-tariq', model, 'ar', 'prj');
        expect(r.prompt).toBe(text.trim());
        expect(r.params.chars).toBe(text.trim().length);
        const shown = quote(r.tool, priceParams(r), ctx).total;
        expect(shown).toBeGreaterThan(0);
        expect(shown).toBe(quote(r.tool, engineParams(r), ctx).total);
      }
    }
  });
  it('the music: made as long as the film, priced on that length', () => {
    for (const sec of [6, 10, 21.5, 36, 65.5, 400]) {
      const r = musicRequest('  calm piano  ', sec, 'prj');
      expect(r.prompt).toBe('calm piano');
      expect(r.params.duration).toBe(musicSeconds(sec));
      const shown = quote(r.tool, priceParams(r), ctx).total;
      expect(shown).toBeGreaterThan(0);
      expect(shown).toBe(quote(r.tool, engineParams(r), ctx).total);
    }
    expect(musicSeconds(6)).toBe(10);
    expect(musicSeconds(41.2)).toBe(42);
    expect(musicSeconds(400)).toBe(180);
    // 4 credits per started 10 s (the live table can differ; the page always asks the server)
    expect(quote('audio.music', musicRequest('x', 30).params, ctx).total).toBe(12);
  });
  it('a music idea follows the film mood and never asks for singing', () => {
    expect(musicIdea({ mood: 'tense', genre: 'horror' })).toMatch(/tense.*horror film score.*no vocals/);
    expect(musicIdea(null)).toMatch(/Instrumental warm, cinematic, short film score/);
  });
});

describe('film sound: timing (pure)', () => {
  it('estimates speech length and whether it fits the scene', () => {
    expect(speechSeconds('', 'ar')).toBe(0);
    expect(speechSeconds('ا'.repeat(50), 'ar')).toBeCloseTo(4.3, 1);
    expect(lineFit(3, 6)).toBe('ok');
    expect(lineFit(6, 6)).toBe('tight');
    expect(lineFit(9, 6)).toBe('long');
  });
  it('places each line at its scene, after the one before it, and refuses one that runs past the film', () => {
    const r = placeLines([{ scene: 0, label: '1', sec: 4 }, { scene: 1, label: '2', sec: 2 }], [3, 6], 20);
    expect(r).toEqual({ ok: true, placed: [{ scene: 0, at: 3.4, end: 7.4 }, { scene: 1, at: 7.7, end: 9.7 }] });
    expect(placeLines([{ scene: 0, label: '1', sec: 30 }], [0], 20)).toEqual({ ok: false, label: '1' });
  });
  it('splits words on screen into short pieces timed by length, and cuts them per segment', () => {
    const c = subtitleChunks('هذه جملة طويلة قليلاً تحكي عن رجل عجوز يزرع شجرة صغيرة في حديقة بيته القديم', 2, 8, 30);
    expect(c.length).toBeGreaterThan(1);
    expect(c.every((x) => x.text.length <= 30)).toBe(true);
    expect(c[0].from).toBe(2);
    expect(c[c.length - 1].to).toBe(8);
    const seg = inSegment(c, 5, 5);
    expect(seg.every((x) => x.from >= 0 && x.to <= 5)).toBe(true);
    expect(inSegment(c, 20, 5)).toEqual([]);
  });
});

describe('film sound: a real mix with the bundled ffmpeg', () => {
  let dir = '';
  beforeAll(async () => { dir = await mkdtemp(join(tmpdir(), 'film-audio-test-')); });
  afterAll(async () => { await rm(dir, { recursive: true, force: true }); });

  it('shots + music + two narrator lines + Arabic words on screen → ducked under the voice, about −16 LUFS', async () => {
    const shot = join(dir, 'shot.mp4');
    await runFfmpeg(['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=854x480:rate=24:duration=5', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', shot]);
    const music = join(dir, 'music.mp3');
    await runFfmpeg(['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=frequency=220:duration=4', '-c:a', 'libmp3lame', '-b:a', '128k', music]); // shorter than the film: it loops
    const l1 = join(dir, 'l1.mp3');
    const l2 = join(dir, 'l2.mp3');
    await runFfmpeg(['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=frequency=1000:duration=2', '-c:a', 'libmp3lame', l1]);
    await runFfmpeg(['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=frequency=1200:duration=1.5', '-c:a', 'libmp3lame', l2]);
    const ps = await probe(shot);
    const frame = filmFrame('16:9', [ps]);

    // the subtitle PNG drawn the same way the join draws it (Alexandria, our code)
    const { drawSubtitle } = await import('@/lib/server/film-render');
    const png = join(dir, 'sub.png');
    await writeFile(png, await drawSubtitle(frame, 'رجل عجوز يزرع شجرة'));
    const sharp = (await import('sharp')).default;
    const meta = await sharp(png).metadata();
    expect(meta.width).toBeGreaterThan(50);
    expect(meta.width).toBeLessThan(frame.w);

    const segs = [join(dir, 's0.mp4'), join(dir, 's1.mp4')];
    await runFfmpeg(filmShotArgs({ file: shot, sec: ps.sec, srcW: ps.w, srcH: ps.h, audio: false, fadeIn: true, subs: [{ png, from: 0.5, to: 2.5 }] }, frame, segs[0]));
    await runFfmpeg(filmShotArgs({ file: shot, sec: ps.sec, srcW: ps.w, srcH: ps.h, audio: false, fadeOut: true }, frame, segs[1]));
    const list = join(dir, 'l.txt');
    await writeFile(list, concatList(segs));
    const joined = join(dir, 'film.mp4');
    await runFfmpeg(filmFinalArgs(list, joined));
    const pj = await probe(joined);

    const mixed = join(dir, 'mix.mp4');
    await runFfmpeg(filmMixArgs({ film: joined, sec: pj.sec, music: { file: music }, lines: [{ file: l1, at: 1 }, { file: l2, at: 6 }], levels: { shots: 70, music: 40, voice: 100 } }, mixed));
    const pm = await probe(mixed);
    expect(pm.audio).toBe(true);
    expect(Math.abs(pm.sec - pj.sec)).toBeLessThan(0.15);
    expect(readFileSync(mixed).byteLength).toBeGreaterThan(10_000);

    const lufs = parseLoudness(await runFfmpeg(loudnessArgs(mixed)));
    expect(lufs).not.toBeNull();
    expect(Math.abs((lufs as number) - LOUDNESS_TARGET)).toBeLessThanOrEqual(LOUDNESS_TOLERANCE);

    // the music (220 Hz) is quieter while the narrator speaks (1.0–3.0 s) than when nobody does (3.6–4.6 s, looped)
    const band = async (ss: number) => {
      const log = await runFfmpeg(['-hide_banner', '-ss', String(ss), '-t', '0.8', '-i', mixed, '-vn', '-af', 'bandpass=f=220:width_type=h:w=60,volumedetect', '-f', 'null', '-']);
      return Number(/mean_volume:\s*(-?[\d.]+) dB/.exec(log)?.[1]);
    };
    const under = await band(1.8);
    const free = await band(3.7);
    expect(free - under).toBeGreaterThan(3);
  }, 180_000);
});

describe('film sound: server rules', () => {
  it('the browser cannot switch the sound on: the render decides it from the account (film.edit + film.audio)', () => {
    const src = readFileSync('lib/server/film-render.ts', 'utf8');
    expect(src).toContain('const audioOn = await filmAudioAllowed(user).catch(() => false);');
    // film.sfx too: decided by the server from the account, after the options from the page are read
    expect(src).toContain("const opts = { ...renderOptionsSchema.parse(raw ?? {}), audio: audioOn, sfx: audioOn && (await filmSfxAllowed(user).catch(() => false)) };");
    const flags = readFileSync('lib/server/film-flags.ts', 'utf8');
    expect(flags).toMatch(/filmAudioAllowed[\s\S]*filmEditAllowed\(user\)\)\s*&&\s*\(await liveOrAdmin\('film\.audio', user\)\)/);
    expect(flags).toMatch(/filmSfxAllowed[\s\S]*filmAudioAllowed\(user\)\)\s*&&\s*\(await liveOrAdmin\('film\.sfx', user\)\)/);
    // the suggestion route is closed behind the same check
    expect(readFileSync('app/api/film/projects/[id]/sfx-suggest/route.ts', 'utf8')).toContain("if (!(await filmSfxAllowed(user))) return fail(404, 'not_found');");
  });
  it('the sound is kept on every save of the film (also while the switch is off)', () => {
    expect(readFileSync('lib/server/film-real.ts', 'utf8')).toMatch(/asFilm[\s\S]*audio: d\.audio/);
  });
  it('the save checks the sound: text length, levels 0–100, known narrator models only', async () => {
    const { filmPatchSchema } = await import('@/lib/server/film');
    const ok = { audio: { music: { prompt: 'calm', genId: null }, voice: 'vn-tariq', voiceModel: 'eleven-v3', lines: { s1: { text: 'مرحبا', genId: null } }, levels: { shots: 70, music: 40, voice: 100 }, subtitles: true } };
    expect(filmPatchSchema.safeParse(ok).success).toBe(true);
    expect(filmPatchSchema.safeParse({ audio: null }).success).toBe(true);
    expect(filmPatchSchema.safeParse({ audio: { lines: { s1: { text: 'x'.repeat(401) } } } }).success).toBe(false);
    expect(filmPatchSchema.safeParse({ audio: { levels: { shots: 101, music: 0, voice: 0 } } }).success).toBe(false);
    expect(filmPatchSchema.safeParse({ audio: { voiceModel: 'some-other-model' } }).success).toBe(false);
  });
  it('every sound text exists in Arabic and English', () => {
    const keys = (o: unknown, p = ''): string[] => (o && typeof o === 'object' ? Object.entries(o).flatMap(([k, v]) => keys(v, p ? `${p}.${k}` : k)) : [p]);
    const ar = JSON.parse(readFileSync('messages/ar/film.json', 'utf8'));
    const en = JSON.parse(readFileSync('messages/en/film.json', 'utf8'));
    for (const part of ['sound', 'render']) expect(keys(ar[part]).sort()).toEqual(keys(en[part]).sort());
    for (const k of ['ok', 'tight', 'long']) expect(ar.sound.voice.fit[k]).toBeTruthy();
    for (const k of ['audio_not_ready', 'narration_too_long', 'music_unreadable', 'line_unreadable', 'mix_failed']) expect(ar.render.errors[k]).toBeTruthy();
    for (const k of ['music_failed', 'lines_unmade', 'subtitles_skipped', 'music_looped']) expect(en.render.notes[k]).toBeTruthy();
  });
});

describe('film sound: failure messages are about sound, and never silent', () => {
  it('every refusal a start can return maps to a sound message', async () => {
    const { soundErrorKey } = await import('@/lib/film-audio');
    expect(soundErrorKey({ code: 'model_maintenance', status: 503 })).toBe('unavailable');
    expect(soundErrorKey({ code: 'provider_unavailable', status: 503 })).toBe('unavailable');
    expect(soundErrorKey({ code: 'audio_unavailable', status: 503 })).toBe('unavailable');
    expect(soundErrorKey({ code: 'concurrency_limit', status: 429 })).toBe('busy');
    expect(soundErrorKey({ code: 'insufficient_credits', status: 402 })).toBe('credits');
    expect(soundErrorKey({ code: 'whatever', status: 401 })).toBe('session');
    expect(soundErrorKey({ code: 'something_new', status: 502 })).toBe('unavailable');
    expect(soundErrorKey({ code: 'something_new', status: 400 })).toBe('generic');
    expect(soundErrorKey(null, false)).toBe('offline');
    expect(soundErrorKey(null, true)).toBe('network');
  });
  it('each sound message says nothing was charged and never points to the video buttons', () => {
    const ar = JSON.parse(readFileSync('messages/ar/film.json', 'utf8')).sound.errors as Record<string, string>;
    const en = JSON.parse(readFileSync('messages/en/film.json', 'utf8')).sound.errors as Record<string, string>;
    for (const k of ['unavailable', 'busy', 'rateLimited', 'spendCap', 'credits', 'session', 'offline', 'network', 'invalid', 'notOpen', 'generic', 'price']) {
      expect(ar[k]).toContain('ما اتخصم أي رصيد');
      expect(en[k]).toContain('No credits were charged');
      expect(ar[k]).not.toMatch(/اللقطات|موديل/);
      expect(en[k]).not.toMatch(/shots|model/i);
    }
  });
  it('the sound window keeps one message per place and also shows a toast', () => {
    const src = readFileSync('components/film/sound-dialog.tsx', 'utf8');
    expect(src).toContain('toast.error(text');
    expect(src).toContain('errs.music &&');
    expect(src).not.toContain('failReason');
  });
});

describe('film.sfx and the music over the whole film (part 3)', () => {
  it('the music covers the title and the end card: 6 shots of 6 s = 36 s → 16 ✦, the price the button asks for', () => {
    expect(filmLength(30, undefined)).toBe(35.5); // both cards on by default
    expect(filmLength(30, { title: true, end: true, fades: true } as never)).toBe(35.5);
    expect(filmLength(30, { title: false, end: false })).toBe(30);
    expect(filmLength(0, undefined)).toBe(0);
    const r = musicRequest('calm', filmLength(30, undefined));
    expect(r.params.duration).toBe(36);
    expect(quote(r.tool, r.params, ctx).total).toBe(16);
    expect(quote('audio.music', musicRequest('calm', 30).params, ctx).total).toBe(12);
  });

  it('a sound effect is as long as its shot (1–10 s) and the shown price is what quote() charges', () => {
    expect(sfxSeconds(5)).toBe(5);
    expect(sfxSeconds(10)).toBe(10);
    expect(sfxSeconds(12)).toBe(10);
    expect(sfxSeconds(0.2)).toBe(1);
    const r = sfxRequest({ on: true, text: 'مطر على الشباك', prompt: 'Steady rain on a window pane' }, 5, 'p1')!;
    // the writer's English goes to the provider while the customer's words are the writer's own
    expect(r).toMatchObject({ tool: 'audio.sfx', prompt: 'Steady rain on a window pane', params: { model: 'eleven-sfx', duration: 5, variations: 1 } });
    expect(quote(r.tool, priceParams(r), ctx).total).toBe(10);
    expect(quote('audio.sfx', sfxRequest({ on: true, text: 'x' }, 10)!.params, ctx).total).toBe(20);
    // edited words: the customer's text goes, and the engine's sfx guard writes the English from it
    expect(sfxRequest({ on: true, text: 'باب خشب', prompt: null }, 5)!.prompt).toBe('باب خشب');
    expect(sfxRequest({ on: true, text: '   ' }, 5)).toBeNull();
  });

  it('editing the words drops the writer English and the made sound; the same words keep them', () => {
    const old = { on: true, text: 'مطر', prompt: 'Rain', genId: 'g1' };
    expect(editSfx(old, 'مطر')).toBe(old);
    expect(editSfx(old, 'مطر خفيف')).toEqual({ on: true, text: 'مطر خفيف', prompt: null, genId: null });
    expect(editSfx(undefined, 'باب').on).toBe(true); // typing in a shot turns it on: the customer chose it
    expect(editSfx(undefined, 'x'.repeat(500)).text).toHaveLength(200);
  });

  it('the save schema keeps the effects (off by default) and refuses too many', async () => {
    const { filmPatchSchema } = await import('@/lib/server/film');
    const ok = filmPatchSchema.safeParse({ audio: { sfx: { s1: { on: false, text: 'مطر', prompt: 'Rain', genId: null } }, levels: { shots: 70, music: 40, voice: 100, sfx: 80 }, music: { prompt: 'x', genId: 'g', sec: 36 } } });
    expect(ok.success).toBe(true);
    const many = Object.fromEntries(Array.from({ length: 61 }, (_, i) => [`s${i}`, { on: false, text: 'x' }]));
    expect(filmPatchSchema.safeParse({ audio: { sfx: many } }).success).toBe(false);
  });

  it('the demo writer suggests in the customer language, with English for the provider, all off', async () => {
    const { suggestSfxDemo } = await import('@/lib/server/film-script');
    const d = { scenes: [{ id: 'a', title: 'x', shots: [{ id: 's1', prompt: 'Rain falls on an old house window', duration: 5 }, { id: 's2', prompt: '', duration: 5 }] }] } as never;
    const ar = suggestSfxDemo(d, 'ar');
    expect(ar).toEqual({ ok: true, items: [{ shotId: 's1', text: 'مطر على الشباك', prompt: expect.stringMatching(/^[\x20-\x7E]+$/) }] });
    const en = suggestSfxDemo(d, 'en');
    expect(en.ok && en.items[0].text).toBe('Rain on a window');
    expect(suggestSfxDemo(d, 'ar', ['s2'])).toEqual({ ok: false, status: 409, code: 'no_shots' });
  });

  it('every new text is in both languages', () => {
    const arFilm = JSON.parse(readFileSync('messages/ar/film.json', 'utf8'));
    const enFilm = JSON.parse(readFileSync('messages/en/film.json', 'utf8'));
    const keys = (o: unknown, p = ''): string[] => Object.entries(o as Record<string, unknown>).flatMap(([k, v]) => (v && typeof v === 'object' ? keys(v, `${p}${k}.`) : [`${p}${k}`]));
    expect(keys(arFilm.sound.sfx).sort()).toEqual(keys(enFilm.sound.sfx).sort());
    for (const k of ['sfx', 'sfxShot']) { expect((arFilm.render.sound as Record<string, string>)[k]).toBeTruthy(); expect((enFilm.render.sound as Record<string, string>)[k]).toBeTruthy(); }
    for (const k of ['sfx_unmade', 'loudness_one_pass']) { expect((arFilm.render.notes as Record<string, string>)[k]).toBeTruthy(); expect((enFilm.render.notes as Record<string, string>)[k]).toBeTruthy(); }
    expect(arFilm.sound.levels.sfx && enFilm.sound.levels.sfx && arFilm.sound.music.short && enFilm.sound.music.short).toBeTruthy();
  });
});
