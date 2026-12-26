import 'server-only';
import { filmEditAllowed } from './film-flags';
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
  filmFrame, filmProblems, filmShotArgs, parseBlack, planLength, sceneFades, TITLE_SEC, type FilmAspect, type Piece,
} from '@/lib/server/compose/film-args';
import { concatList } from '@/lib/server/compose/ad-args';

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
  constructor(public status: number, public code: string, public detail?: string) { super(code); }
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
  const opts = renderOptionsSchema.parse(raw ?? {});
  const p = await loadProject(user.id, projectId);
  if (!p) throw new RenderError(404, 'not_found');
  const { shots, missing, seconds } = await checkReady(user.id, p.data);
  if (!shots.length) throw new RenderError(409, 'no_shots');
  if (missing.length) throw new RenderError(409, 'shots_not_ready', missing.join(','));
  if (seconds > FILM_MAX_SEC) throw new RenderError(413, 'film_too_long', String(seconds));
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

async function runRender(id: string): Promise<void> {
  const { data } = await db().from('film_renders').select('*').eq('id', id).maybeSingle();
  const r = data as Row | null;
  if (!r || r.status !== 'queued') return;
  await setRow(id, { status: 'composing', stage: 'prepare', progress: 3, started_at: new Date().toISOString() });
  const dir = await mkdtemp(join(tmpdir(), 'vinom-film-'));
  const notes: string[] = [];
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
      const file = await fetchTo(ready.get(s.shot.genId as string) as string, join(dir, `src-${i}`));
      const info = await probe(file);
      if (!info.w || !info.h || !info.sec) throw new RenderError(422, 'shot_unreadable', s.label);
      const black = blackShare(parseBlack(await runFfmpeg(blackArgs(file)).catch(() => '')), info.sec);
      if (black >= BLACK_SHOT_RATIO) throw new RenderError(422, 'shot_black', s.label);
      src.push({ label: s.label, scene: s.scene, file, w: info.w, h: info.h, sec: Math.min(info.sec, (Number(s.shot.duration) || info.sec) + 0.25), audio: info.audio });
      await setRow(id, { progress: 3 + Math.round(((i + 1) / shots.length) * 14) });
    }
    const frame = filmFrame(['16:9', '9:16', '21:9'].includes(aspect) ? aspect : '16:9', src);

    // 2) the pieces, in order: title, shots, end
    const titleText = cleanCardText(opts.titleText ?? p.name);
    const endText = cleanCardText(opts.endText) || (opts.locale === 'ar' ? 'النهاية' : 'The End');
    const pieces: Piece[] = [];
    const segs: string[] = [];
    const total = (opts.title && titleText ? 1 : 0) + src.length + (opts.end ? 1 : 0);
    const step = async () => setRow(id, { stage: 'join', progress: 17 + Math.round((segs.length / total) * 68) });
    const card = async (kind: 'title' | 'end', lines: Parameters<typeof drawCard>[1], sec: number) => {
      try {
        const png = join(dir, `${kind}.png`);
        await writeFile(png, await drawCard(frame, lines, kind === 'end'));
        const out = join(dir, `seg-${segs.length}.mp4`);
        await runFfmpeg(filmCardArgs(png, frame, sec, out));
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
    for (const [i, s] of src.entries()) {
      const out = join(dir, `seg-${segs.length}.mp4`);
      await runFfmpeg(filmShotArgs({ file: s.file, sec: s.sec, srcW: s.w, srcH: s.h, audio: s.audio, ...fades[i] }, frame, out));
      segs.push(out); pieces.push({ kind: 'shot', label: s.label, sec: s.sec });
      await step();
    }
    if (opts.end) await card('end', [{ text: endText, size: 0.075, weight: 'bold' }], END_SEC);

    // 3) join, then check before the customer sees it
    await setRow(id, { stage: 'check', progress: 87 });
    const list = join(dir, 'film.txt');
    await writeFile(list, concatList(segs));
    const file = join(dir, 'film.mp4');
    await runFfmpeg(filmFinalArgs(list, file));
    const bytes = labelAiOutput(new Uint8Array(await readFile(file))).bytes;
    const probed = await probe(file);
    const problems = filmProblems({ pieces, made: segs.length, probed, frame, bytes: bytes.byteLength, maxBytes: MAX_BYTES });
    const s = sniff(bytes);
    if (!s || s.kind !== 'video') problems.push('unreadable');
    if (problems.length) throw new RenderError(500, problems.includes('too_large') ? 'too_large' : 'check_failed', problems.join(','));

    // 4) store: the same film joined again replaces its library file and row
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
      checks: { pieces: pieces.length, expectedSec: planLength(pieces), sec: probed.sec, audio: probed.audio, bytes: bytes.byteLength, notes },
    });
  } catch (e) {
    const code = e instanceof RenderError ? e.code : 'compose_failed';
    const detail = e instanceof RenderError ? e.detail ?? null : null;
    console.error('[film-render] failed', id, code, detail ?? '', e instanceof RenderError ? '' : (e instanceof Error ? e.message.slice(0, 300) : String(e)));
    await setRow(id, { status: 'failed', stage: null, error: code, detail, finished_at: new Date().toISOString(), checks: notes.length ? { notes } : null });
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

/** for tests: run one queued render now (local ffmpeg), skipping `after()` */
export const runFilmRenderForTest = (id: string) => runRender(id);
