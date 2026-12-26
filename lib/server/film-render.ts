import 'server-only';
import { filmAudioAllowed, filmEditAllowed, filmSfxAllowed } from './film-flags';
import { after } from 'next/server';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { createServiceClient } from '@/lib/supabase/admin';
import type { User } from '@/lib/types';
import { rateLimit } from '@/lib/server/rate-limit';
import { GEN_BUCKET, signPaths } from '@/lib/server/gen/storage';
import { getObject, putObject, R2_PREFIX } from '@/lib/server/storage';
import { sniff } from '@/lib/server/media/sniff';
import { labelAiOutput } from '@/lib/server/media/provenance';
import { fontsDir } from '@/lib/server/billing/pdf-fonts';
import { markPng } from '@/lib/server/gen/watermark';
import { probe, runFfmpeg } from '@/lib/server/compose/ffmpeg';
import {
  blackArgs, blackShare, BLACK_SHOT_RATIO, cleanCardText, END_SEC, escapeMarkup, FILM_MAX_SEC, filmCardArgs, filmFinalArgs,
  filmFrame, filmMixArgs, filmProblems, parseLoudnormJson, filmShotArgs, LOUDNESS_TARGET, LOUDNESS_TOLERANCE, loudnessArgs, parseBlack, parseLoudness,
  planLength, sceneFades, segLength, TITLE_SEC, type FilmAspect, type Piece,
} from '@/lib/server/compose/film-args';
import { concatList } from '@/lib/server/compose/ad-args';
import { inSegment, levelsOf, placeLines, subtitleChunks, type FilmAudio } from '@/lib/film-audio';

/**
 * Film phase 2, part 1 (flag film.edit): «اجمع الفيلم». The server joins the finished shots, in storyboard order, into
 * one MP4 with a title card and an end card drawn by our code (never by a model), checks the result, and stores it in
 * the owner's library. FREE: no credits are taken at any point, so a failure can never cost the customer anything;
 * it ends with an error code the page turns into a clear message.
 */
export const FILM_EDIT_FLAG = 'film.edit';
/** a render that started this long ago and never finished (the server restarted) is reported as failed */
const STALE_MS = 15 * 60_000;
/** Supabase Free: 50 MB per file */
const MAX_BYTES = 48 * 1024 * 1024;

export const renderOptionsSchema = z.object({
  title: z.boolean().default(true),
  titleText: z.string().max(200).optional(),
  end: z.boolean().default(true),
  endText: z.string().max(200).optional(),
  fades: z.boolean().default(true),
  locale: z.enum(['ar', 'en']).default('ar'),
  /** film.audio for this account, decided by the server when the render starts (never read from the request) */
  audio: z.boolean().default(false),
  /** film.sfx for this account, decided by the server the same way */
  sfx: z.boolean().default(false),
});
export type RenderOptions = z.infer<typeof renderOptionsSchema>;

type Row = {
  id: string; user_id: string; project_id: string; status: 'queued' | 'composing' | 'done' | 'failed'; stage: string | null; progress: number;
  options: RenderOptions; error: string | null; detail: string | null; asset_id: string | null; duration_sec: number | null;
  width: number | null; height: number | null; checks: unknown; started_at: string | null; finished_at: string | null; created_at: string;
};
type FilmShotData = { id: string; duration: number; genId?: string | null };
type FilmSceneData = { id: string; shots: FilmShotData[] };

// the generated types do not know the new table yet
const db = () => createServiceClient() as unknown as SupabaseClient;

export class RenderError extends Error {
  /** `internal`: the real cause (e.g. ffmpeg's message), kept in film_render_failures only, never sent to the page */
  constructor(public status: number, public code: string, public detail?: string, public internal?: string) { super(code); }
}

/** film.live and film.edit for this account: the same answer /api/me gives the browser (lib/server/film-flags.ts). */
export const filmEditOn = (user: User) => filmEditAllowed(user);

/** The shots that go into the film, in order, with their label (scene.shot, as the storyboard shows them). */
export function filmShots(data: unknown): { label: string; scene: number; shot: FilmShotData }[] {
  const scenes = (data as { scenes?: FilmSceneData[] } | null)?.scenes;
  if (!Array.isArray(scenes)) return [];
  return scenes.flatMap((sc, i) => (Array.isArray(sc.shots) ? sc.shots : []).map((s, j) => ({ label: `${i + 1}.${j + 1}`, scene: i, shot: s })));
}

async function loadProject(userId: string, projectId: string) {
  const { data } = await db().from('projects').select('id, user_id, name, kind, data').eq('id', projectId).eq('user_id', userId).maybeSingle();
  const p = data as { id: string; name: string; kind: string; data: unknown } | null;
  return p && p.kind === 'film' ? p : null;
}

async function readyOutputs(userId: string, genIds: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (!genIds.length) return out;
  const { data } = await db().from('generations').select('id, status, outputs').eq('user_id', userId).in('id', genIds);
  for (const g of (data ?? []) as { id: string; status: string; outputs: unknown }[]) {
    const o = Array.isArray(g.outputs) ? (g.outputs as { path?: string }[])[0] : undefined;
    if (g.status === 'succeeded' && o?.path) out.set(g.id, o.path);
  }
  return out;
}

type GenState = 'pending' | 'ready' | 'failed' | 'missing';
async function genStates(userId: string, genIds: string[]): Promise<Map<string, { state: GenState; path?: string }>> {
  const out = new Map<string, { state: GenState; path?: string }>();
  if (!genIds.length) return out;
  const { data } = await db().from('generations').select('id, status, outputs').eq('user_id', userId).in('id', genIds);
  for (const g of (data ?? []) as { id: string; status: string; outputs: unknown }[]) {
    const o = Array.isArray(g.outputs) ? (g.outputs as { path?: string }[])[0] : undefined;
    out.set(g.id, g.status === 'succeeded' && o?.path ? { state: 'ready', path: o.path }
      : g.status === 'queued' || g.status === 'running' ? { state: 'pending' } : { state: 'failed' });
  }
  return out;
}

/**
 * film.audio: what of the film's sound can go in now. Music and narrator lines are ordinary paid generations made
 * earlier from the page; here they are only read. `pending` = still being made (the join waits for them).
 */
export async function audioPlan(userId: string, data: unknown, sfxOn = false) {
  const d = data as { scenes?: { id: string }[]; audio?: FilmAudio | null } | null;
  const a = d?.audio;
  if (!a) return null;
  const scenes = Array.isArray(d?.scenes) ? d!.scenes : [];
  const lineList = scenes.map((sc, i) => ({ scene: i, label: String(i + 1), line: a.lines?.[sc.id] })).filter((l) => l.line?.text?.trim());
  // film.sfx: only the shots the customer turned on (and still in the film)
  const sfxList = sfxOn ? filmShots(data).map((s, k) => ({ index: k, label: s.label, item: a.sfx?.[(s.shot as { id?: string }).id ?? ''] })).filter((x) => x.item?.on && x.item.text?.trim()) : [];
  const ids = [a.music?.genId, ...lineList.map((l) => l.line?.genId), ...sfxList.map((x) => x.item?.genId)].filter((x): x is string => !!x);
  const st = await genStates(userId, ids);
  const of = (id?: string | null) => (id ? st.get(id) ?? { state: 'missing' as GenState } : null);
  const music = of(a.music?.genId);
  const lines = lineList.map((l) => ({ scene: l.scene, label: l.label, text: l.line!.text.trim(), gen: of(l.line?.genId) }));
  const sfx = sfxList.map((x) => ({ index: x.index, label: x.label, gen: of(x.item?.genId) }));
  const pending = [
    ...(music?.state === 'pending' ? ['music'] : []), ...lines.filter((l) => l.gen?.state === 'pending').map((l) => l.label),
    ...sfx.filter((x) => x.gen?.state === 'pending').map((x) => `sfx ${x.label}`),
  ];
  return {
    music: music ? music.state : 'none' as const,
    musicPath: music?.state === 'ready' ? music.path! : null,
    lines: lines.filter((l) => l.gen?.state === 'ready').map((l) => ({ scene: l.scene, label: l.label, text: l.text, path: l.gen!.path! })),
    unmade: lines.filter((l) => !l.gen || l.gen.state === 'failed' || l.gen.state === 'missing').map((l) => l.label),
    /** film.sfx: effects ready to go in (by the shot's place in the film), and the ones turned on but not made */
    sfx: sfx.filter((x) => x.gen?.state === 'ready').map((x) => ({ index: x.index, label: x.label, path: x.gen!.path! })),
    sfxUnmade: sfx.filter((x) => !x.gen || x.gen.state === 'failed' || x.gen.state === 'missing').map((x) => x.label),
    pending,
    levels: levelsOf(a),
    subtitles: a.subtitles !== false,
  };
}
export type AudioPlan = NonNullable<Awaited<ReturnType<typeof audioPlan>>>;

/** What the page shows before it starts: is every shot ready, and is the film within the limit? */
export async function checkReady(userId: string, data: unknown) {
  const shots = filmShots(data);
  const ready = await readyOutputs(userId, shots.map((s) => s.shot.genId).filter((x): x is string => !!x));
  const missing = shots.filter((s) => !s.shot.genId || !ready.has(s.shot.genId)).map((s) => s.label);
  const seconds = shots.reduce((n, s) => n + (Number(s.shot.duration) || 0), 0);
  return { shots, ready, missing, seconds };
}

// ------------------------------------------------------------------ start / read

export async function startFilmRender(user: User, projectId: string, raw: unknown) {
  const audioOn = await filmAudioAllowed(user).catch(() => false);
  const opts = { ...renderOptionsSchema.parse(raw ?? {}), audio: audioOn, sfx: audioOn && (await filmSfxAllowed(user).catch(() => false)) };
  const p = await loadProject(user.id, projectId);
  if (!p) throw new RenderError(404, 'not_found');
  const { shots, missing, seconds } = await checkReady(user.id, p.data);
  if (!shots.length) throw new RenderError(409, 'no_shots');
  if (missing.length) throw new RenderError(409, 'shots_not_ready', missing.join(','));
  if (seconds > FILM_MAX_SEC) throw new RenderError(413, 'film_too_long', String(seconds));
  if (opts.audio) {
    const a = await audioPlan(user.id, p.data, opts.sfx);
    if (a?.pending.length) throw new RenderError(409, 'audio_not_ready', a.pending.join(','));
  }
  await failStale(user.id);
  const { data: busy } = await db().from('film_renders').select('id').eq('user_id', user.id).in('status', ['queued', 'composing']).limit(1);
  if (busy?.length) throw new RenderError(409, 'render_busy');
  if (!(await rateLimit('film:render', user.id).catch(() => false))) throw new RenderError(429, 'rate_limited');
  const { data: row, error } = await db().from('film_renders')
    .insert({ user_id: user.id, project_id: p.id, status: 'queued', stage: 'waiting', progress: 0, options: opts })
    .select('*').single();
  if (error || !row) throw new RenderError(500, 'server_error');
  after(() => enqueue((row as Row).id));
  return toView(row as Row, null);
}

export async function latestFilmRender(user: User, projectId: string) {
  await failStale(user.id);
  const { data } = await db().from('film_renders').select('*').eq('project_id', projectId).eq('user_id', user.id)
    .order('created_at', { ascending: false }).limit(1).maybeSingle();
  const r = data as Row | null;
  if (!r) return null;
  let url: string | null = null;
  if (r.status === 'done' && r.asset_id) {
    const { data: a } = await db().from('assets').select('storage_path, trashed_at').eq('id', r.asset_id).eq('user_id', user.id).maybeSingle();
    const path = (a as { storage_path?: string; trashed_at?: string | null } | null);
    if (path?.storage_path && !path.trashed_at) url = (await signPaths(GEN_BUCKET, [path.storage_path])).get(path.storage_path) ?? null;
  }
  return toView(r, url);
}

/** Bytes of the finished film for the same-site download (a signed storage link cannot force a file name). */
export async function filmRenderFile(user: User, projectId: string): Promise<{ bytes: Uint8Array; name: string } | null> {
  const { data } = await db().from('film_renders').select('asset_id').eq('project_id', projectId).eq('user_id', user.id).eq('status', 'done')
    .order('created_at', { ascending: false }).limit(1).maybeSingle();
  const id = (data as { asset_id?: string } | null)?.asset_id;
  if (!id) return null;
  const { data: a } = await db().from('assets').select('storage_path, name, trashed_at').eq('id', id).eq('user_id', user.id).maybeSingle();
  const asset = a as { storage_path: string; name: string; trashed_at: string | null } | null;
  if (!asset || asset.trashed_at) return null;
  const bytes = await getObject(GEN_BUCKET, asset.storage_path);
  return bytes ? { bytes, name: asset.name } : null;
}

function toView(r: Row, url: string | null) {
  return {
    id: r.id, status: r.status, stage: r.stage, progress: r.progress, error: r.error, detail: r.detail,
    durationSec: r.duration_sec == null ? null : Number(r.duration_sec), width: r.width, height: r.height,
    assetId: r.asset_id, url, createdAt: r.created_at, finishedAt: r.finished_at, checks: r.checks ?? null,
  };
}
export type FilmRenderView = ReturnType<typeof toView>;

async function failStale(userId: string) {
  const before = new Date(Date.now() - STALE_MS).toISOString();
  await db().from('film_renders').update({ status: 'failed', error: 'server_restart', finished_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq('user_id', userId).in('status', ['queued', 'composing']).lt('updated_at', before);
}

// ------------------------------------------------------------------ the work (one at a time per server process)

let chain: Promise<void> = Promise.resolve();
function enqueue(id: string): Promise<void> {
  chain = chain.then(() => runRender(id)).catch(() => {});
  return chain;
}

async function setRow(id: string, patch: Partial<Row>) {
  await db().from('film_renders').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', id);
}

async function fetchTo(path: string, base: string): Promise<string> {
  const bytes = await getObject(GEN_BUCKET, path);
  if (!bytes) throw new RenderError(500, 'shot_missing');
  const file = `${base}.${sniff(bytes)?.ext ?? 'mp4'}`;
  await writeFile(file, bytes);
  return file;
}

/** A full-frame card: black, the lines centred in the brand font (Alexandria), the VINOM mark under the end card. */
export async function drawCard(frame: { w: number; h: number }, lines: { text: string; size: number; weight: 'bold' | 'medium'; muted?: boolean }[], mark: boolean): Promise<Buffer> {
  const sharp = (await import('sharp')).default;
  const parts: { input: Buffer; w: number; h: number }[] = [];
  for (const l of lines) {
    const px = Math.max(14, Math.round(Math.min(frame.w, frame.h) * l.size));
    const input = await sharp({
      text: {
        text: `<span foreground="${l.muted ? '#b9b4ad' : '#ffffff'}">${escapeMarkup(l.text)}</span>`,
        font: `Alexandria ${l.weight === 'bold' ? 'Bold' : 'Medium'} ${px}`,
        fontfile: join(fontsDir(), l.weight === 'bold' ? 'Alexandria-Bold.ttf' : 'Alexandria-Medium.ttf'),
        width: Math.round(frame.w * 0.84), align: 'centre', rgba: true, dpi: 72, spacing: Math.round(px * 0.25),
      },
    }).png().toBuffer();
    const m = await sharp(input).metadata();
    parts.push({ input, w: m.width ?? 0, h: m.height ?? 0 });
  }
  if (mark) {
    const input = await markPng(Math.round(Math.min(frame.w, frame.h) * 0.28));
    const m = await sharp(input).metadata();
    parts.push({ input, w: m.width ?? 0, h: m.height ?? 0 });
  }
  const gap = Math.round(frame.h * 0.04);
  const total = parts.reduce((n, p) => n + p.h, 0) + gap * Math.max(0, parts.length - 1);
  let y = Math.round((frame.h - total) / 2);
  const composite = parts.map((p) => { const c = { input: p.input, left: Math.max(0, Math.round((frame.w - p.w) / 2)), top: Math.max(0, y) }; y += p.h + gap; return c; });
  return sharp({ create: { width: frame.w, height: frame.h, channels: 3, background: '#050505' } }).composite(composite).png().toBuffer();
}

/** One piece of the narrator's words: white Alexandria on a soft dark box, sized from the frame (our code, not a model). */
export async function drawSubtitle(frame: { w: number; h: number }, text: string): Promise<Buffer> {
  const sharp = (await import('sharp')).default;
  const px = Math.max(14, Math.round(Math.min(frame.w, frame.h) * 0.048));
  const txt = await sharp({
    text: {
      text: `<span foreground="#ffffff">${escapeMarkup(text)}</span>`,
      font: `Alexandria Medium ${px}`, fontfile: join(fontsDir(), 'Alexandria-Medium.ttf'),
      width: Math.round(frame.w * 0.84), align: 'centre', rgba: true, dpi: 72, spacing: Math.round(px * 0.2),
    },
  }).png().toBuffer();
  const m = await sharp(txt).metadata();
  const padX = Math.round(px * 0.7), padY = Math.round(px * 0.4);
  const w = (m.width ?? 0) + padX * 2, h = (m.height ?? 0) + padY * 2;
  const box = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" rx="${Math.round(px * 0.35)}" fill="#000" fill-opacity="0.58"/></svg>`);
  return sharp(box).composite([{ input: txt, left: padX, top: padY }]).png().toBuffer();
}

/** the host refused a thread or memory (a shared server caps both per account): worth one more try with one thread */
const HOST_SHORT = /Resource temporarily unavailable|pthread_create failed|Cannot allocate memory|out of memory/i;
export const isHostShort = (e: unknown) => e instanceof Error && HOST_SHORT.test(e.message);
async function ffRetry(make: (threads: number) => string[]): Promise<string> {
  try {
    return await runFfmpeg(make(2));
  } catch (e) {
    if (!isHostShort(e)) throw e;
    console.warn('[film-render] host short of threads, trying again with one', e instanceof Error ? e.message.slice(0, 160) : e);
    await new Promise((r) => setTimeout(r, 1500));
    return runFfmpeg(make(1));
  }
}

/** the real reason a join failed, for us only: RLS on, no policy, so a customer cannot read it (not even their own) */
async function logFailure(r: Pick<Row, 'id' | 'user_id' | 'project_id'>, code: string, stage: string, reason: string) {
  const { error } = await db().from('film_render_failures').insert({ render_id: r.id, user_id: r.user_id, project_id: r.project_id, code, stage, reason: reason.slice(0, 2000) });
  if (error) console.error('[film-render] could not keep the failure reason', error.message);
}

async function runRender(id: string): Promise<void> {
  const { data } = await db().from('film_renders').select('*').eq('id', id).maybeSingle();
  const r = data as Row | null;
  if (!r || r.status !== 'queued') return;
  await setRow(id, { status: 'composing', stage: 'prepare', progress: 3, started_at: new Date().toISOString() });
  const dir = await mkdtemp(join(tmpdir(), 'vinom-film-'));
  const notes: string[] = [];
  let where = 'prepare';
  try {
    const p = await loadProject(r.user_id, r.project_id);
    if (!p) throw new RenderError(404, 'not_found');
    const { shots, ready, missing, seconds } = await checkReady(r.user_id, p.data);
    if (!shots.length) throw new RenderError(409, 'no_shots');
    if (missing.length) throw new RenderError(409, 'shots_not_ready', missing.join(','));
    if (seconds > FILM_MAX_SEC) throw new RenderError(413, 'film_too_long', String(seconds));
    const opts = renderOptionsSchema.parse(r.options ?? {});
    const aspect = ((p.data as { settings?: { aspectRatio?: string } })?.settings?.aspectRatio ?? '16:9') as FilmAspect;

    // 1) download each shot, read it, and refuse a shot that came out black
    const src: { label: string; scene: number; file: string; w: number; h: number; sec: number; audio: boolean }[] = [];
    for (const [i, s] of shots.entries()) {
      where = `download:${s.label}`;
      const file = await fetchTo(ready.get(s.shot.genId as string) as string, join(dir, `src-${i}`));
      const info = await probe(file);
      if (!info.w || !info.h || !info.sec) throw new RenderError(422, 'shot_unreadable', s.label);
      const black = blackShare(parseBlack(await runFfmpeg(blackArgs(file)).catch(() => '')), info.sec);
      if (black >= BLACK_SHOT_RATIO) throw new RenderError(422, 'shot_black', s.label);
      src.push({ label: s.label, scene: s.scene, file, w: info.w, h: info.h, sec: Math.min(info.sec, (Number(s.shot.duration) || info.sec) + 0.25), audio: info.audio });
      await setRow(id, { progress: 3 + Math.round(((i + 1) / shots.length) * 14) });
    }
    const frame = filmFrame(['16:9', '9:16', '21:9'].includes(aspect) ? aspect : '16:9', src);

    // 1b) film.audio: the music and the narrator lines already made (paid when they were made; read here, free)
    where = 'sound';
    const plan = opts.audio ? await audioPlan(r.user_id, p.data, opts.sfx) : null;
    if (plan?.pending.length) throw new RenderError(409, 'audio_not_ready', plan.pending.join(','));
    let music: { file: string; sec: number } | null = null;
    const voiceLines: { scene: number; label: string; text: string; file: string; sec: number }[] = [];
    const sfxFiles = new Map<number, string>();
    if (plan) {
      if (plan.musicPath) {
        const file = await fetchTo(plan.musicPath, join(dir, 'music')).catch(() => { throw new RenderError(422, 'music_unreadable'); });
        const info = await probe(file);
        if (!info.sec || !info.audio) throw new RenderError(422, 'music_unreadable');
        music = { file, sec: info.sec };
      }
      if (plan.music === 'failed') notes.push('music_failed');
      for (const l of plan.lines) {
        const file = await fetchTo(l.path, join(dir, `line-${l.scene}`)).catch(() => { throw new RenderError(422, 'line_unreadable', l.label); });
        const info = await probe(file);
        if (!info.sec || !info.audio) throw new RenderError(422, 'line_unreadable', l.label);
        voiceLines.push({ scene: l.scene, label: l.label, text: l.text, file, sec: info.sec });
      }
      if (plan.unmade.length) notes.push(`lines_unmade:${plan.unmade.join(',')}`);
      for (const x of plan.sfx) {
        const file = await fetchTo(x.path, join(dir, `sfx-${x.index}`)).catch(() => { throw new RenderError(422, 'sfx_unreadable', x.label); });
        const info = await probe(file);
        if (!info.sec || !info.audio) throw new RenderError(422, 'sfx_unreadable', x.label);
        sfxFiles.set(x.index, file);
      }
      if (plan.sfxUnmade.length) notes.push(`sfx_unmade:${plan.sfxUnmade.join(',')}`);
    }

    // 2) the pieces, in order: title, shots, end
    const titleText = cleanCardText(opts.titleText ?? p.name);
    const endText = cleanCardText(opts.endText) || (opts.locale === 'ar' ? 'النهاية' : 'The End');
    const pieces: Piece[] = [];
    const segs: string[] = [];
    const total = (opts.title && titleText ? 1 : 0) + src.length + (opts.end ? 1 : 0);
    const step = async () => setRow(id, { stage: 'join', progress: 17 + Math.round((segs.length / total) * 68) });
    const card = async (kind: 'title' | 'end', lines: Parameters<typeof drawCard>[1], sec: number) => {
      where = kind;
      try {
        const png = join(dir, `${kind}.png`);
        await writeFile(png, await drawCard(frame, lines, kind === 'end'));
        const out = join(dir, `seg-${segs.length}.mp4`);
        await ffRetry((threads) => filmCardArgs(png, frame, sec, out, { threads }));
        segs.push(out); pieces.push({ kind, sec });
      } catch (e) {
        // the text could not be drawn on this server: the film still comes out, without this card, and the page says so
        console.error('[film-render] card failed', kind, e instanceof Error ? e.message.slice(0, 200) : e);
        notes.push(`${kind}_skipped`);
      }
      await step();
    };
    if (opts.title && titleText) await card('title', [{ text: titleText, size: 0.085, weight: 'bold' }], TITLE_SEC);
    const sizes: number[] = [];
    for (const [i, s] of src.entries()) { if (i > 0 && s.scene === src[i - 1].scene) sizes[sizes.length - 1]++; else sizes.push(1); }
    const fades = sceneFades(sizes, opts.fades);

    // the film's clock: where each scene starts once the title is in, and where each narrator line plays
    const titleSec = pieces.some((x) => x.kind === 'title') ? TITLE_SEC : 0;
    const segStart: number[] = [];
    const sceneStart: number[] = [];
    let t = titleSec;
    for (const s of src) { segStart.push(t); if (sceneStart[s.scene] === undefined) sceneStart[s.scene] = t; t += segLength(s.sec); }
    const shotsEnd = t;
    const filmSec = shotsEnd + (opts.end ? END_SEC : 0);
    let placedLines: { file: string; at: number }[] = [];
    let chunks: { text: string; from: number; to: number }[] = [];
    if (voiceLines.length) {
      const placed = placeLines(voiceLines, sceneStart, filmSec - 0.3);
      if (!placed.ok) throw new RenderError(422, 'narration_too_long', placed.label);
      const byScene = new Map(voiceLines.map((l) => [l.scene, l]));
      placedLines = placed.placed.map((x) => ({ file: byScene.get(x.scene)!.file, at: x.at }));
      if (plan?.subtitles) chunks = placed.placed.flatMap((x) => subtitleChunks(byScene.get(x.scene)!.text, x.at, Math.min(x.end, shotsEnd), frame.w < frame.h ? 26 : 42));
    }
    // the narrator's words: one PNG per piece, drawn by our code; if this server cannot draw text, the film comes out without them
    const subPng = new Map<string, string>();
    if (chunks.length) {
      where = 'subtitles';
      try {
        for (const c of chunks) if (!subPng.has(c.text)) {
          const png = join(dir, `sub-${subPng.size}.png`);
          await writeFile(png, await drawSubtitle(frame, c.text));
          subPng.set(c.text, png);
        }
      } catch (e) {
        console.error('[film-render] subtitles failed', e instanceof Error ? e.message.slice(0, 200) : e);
        notes.push('subtitles_skipped');
        subPng.clear();
      }
    }
    for (const [i, s] of src.entries()) {
      const out = join(dir, `seg-${segs.length}.mp4`);
      const subs = subPng.size ? inSegment(chunks, segStart[i], segLength(s.sec)).map((c) => ({ png: subPng.get(c.text)!, from: c.from, to: c.to })) : [];
      where = `shot:${s.label}${subs.length ? `+${subs.length} subtitles` : ''}`;
      await ffRetry((threads) => filmShotArgs({ file: s.file, sec: s.sec, srcW: s.w, srcH: s.h, audio: s.audio, ...fades[i], subs }, frame, out, { threads }));
      segs.push(out); pieces.push({ kind: 'shot', label: s.label, sec: s.sec });
      await step();
    }
    if (opts.end) await card('end', [{ text: endText, size: 0.075, weight: 'bold' }], END_SEC);

    // 3) join, then check before the customer sees it
    where = 'join';
    await setRow(id, { stage: 'check', progress: 87 });
    const list = join(dir, 'film.txt');
    await writeFile(list, concatList(segs));
    const joined = join(dir, 'film.mp4');
    await ffRetry(() => filmFinalArgs(list, joined));
    // film.audio: the music and the narrator go in over the shots' sound, ducked under the voice, then −16 LUFS
    let file = joined;
    let loudness: number | null = null;
    const sfxPlaced = [...sfxFiles].map(([i, file]) => ({ file, at: segStart[i], len: segLength(src[i].sec) }));
    if (music || placedLines.length || sfxPlaced.length) {
      where = 'mix';
      await setRow(id, { stage: 'mix', progress: 89 });
      const mixed = join(dir, 'film-mix.mp4');
      const sec = (await probe(joined)).sec || filmSec;
      try {
        const mix = { film: joined, sec, music: music ? { file: music.file } : null, lines: placedLines, sfx: sfxPlaced, levels: plan!.levels };
        // loudness in two passes: hear the mix first, then land on −16 LUFS with those numbers (one pass alone falls short)
        const measured = parseLoudnormJson(await ffRetry(() => filmMixArgs(mix, '', { measure: true })).catch(() => ''));
        if (!measured) notes.push('loudness_one_pass');
        await ffRetry(() => filmMixArgs(mix, mixed, measured ? { measured } : undefined));
      } catch (e) {
        console.error('[film-render] mix failed', e instanceof Error ? e.message.slice(0, 300) : e);
        throw new RenderError(500, 'mix_failed', undefined, e instanceof Error ? e.message : String(e));
      }
      file = mixed;
      if (music && music.sec < sec - 0.5) notes.push('music_looped');
      loudness = parseLoudness(await runFfmpeg(loudnessArgs(mixed)).catch(() => ''));
    }
    where = 'check';
    const bytes = labelAiOutput(new Uint8Array(await readFile(file))).bytes;
    const probed = await probe(file);
    const problems = filmProblems({ pieces, made: segs.length, probed, frame, bytes: bytes.byteLength, maxBytes: MAX_BYTES });
    if (loudness !== null && Math.abs(loudness - LOUDNESS_TARGET) > LOUDNESS_TOLERANCE) problems.push('loudness');
    if ((music || placedLines.length || sfxPlaced.length) && loudness === null) problems.push('loudness_unmeasured');
    const s = sniff(bytes);
    if (!s || s.kind !== 'video') problems.push('unreadable');
    if (problems.length) throw new RenderError(500, problems.includes('too_large') ? 'too_large' : 'check_failed', problems.join(','));

    // 4) store: the same film joined again replaces its library file and row
    where = 'store';
    await setRow(id, { stage: 'store', progress: 93 });
    const plain = `${r.user_id}/films/${p.id}/film.mp4`;
    let path: string;
    try { path = await putObject(GEN_BUCKET, plain, bytes, 'video/mp4', { upsert: true }); } catch { throw new RenderError(502, 'storage_failed'); }
    const name = (cleanCardText(p.name) || 'VINOM film').slice(0, 200);
    const { data: existing } = await db().from('assets').select('id').eq('user_id', r.user_id).in('storage_path', [plain, `${R2_PREFIX}${plain}`]).limit(1).maybeSingle();
    const asset = { user_id: r.user_id, kind: 'video', source: 'generation', name, storage_path: path, mime_type: 'video/mp4', width: probed.w, height: probed.h, duration_sec: Number(probed.sec.toFixed(2)), size_bytes: bytes.byteLength, trashed_at: null };
    const res = existing
      ? await db().from('assets').update(asset).eq('id', (existing as { id: string }).id).select('id').single()
      : await db().from('assets').insert(asset).select('id').single();
    if (res.error || !res.data) throw new RenderError(502, 'storage_failed');
    await setRow(id, {
      status: 'done', stage: 'done', progress: 100, asset_id: (res.data as { id: string }).id, duration_sec: Number(probed.sec.toFixed(2)),
      width: probed.w, height: probed.h, finished_at: new Date().toISOString(), error: null, detail: null,
      checks: {
        pieces: pieces.length, expectedSec: planLength(pieces), sec: probed.sec, audio: probed.audio, bytes: bytes.byteLength, notes,
        ...(plan ? { music: !!music, lines: placedLines.length, subtitles: subPng.size > 0, loudness, sfx: sfxPlaced.length } : {}),
      },
    });
  } catch (e) {
    const code = e instanceof RenderError ? e.code : 'compose_failed';
    const detail = e instanceof RenderError ? e.detail ?? null : null;
    const reason = e instanceof RenderError ? [e.detail, e.internal].filter(Boolean).join(' | ') || code : (e instanceof Error ? e.message : String(e));
    console.error('[film-render] failed', id, code, where, reason.slice(0, 300));
    await setRow(id, { status: 'failed', stage: null, error: code, detail, finished_at: new Date().toISOString(), checks: notes.length ? { notes } : null });
    await logFailure(r, code, where, reason).catch(() => {});
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

/** for tests: run one queued render now (local ffmpeg), skipping `after()` */
export const runFilmRenderForTest = (id: string) => runRender(id);
