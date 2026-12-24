import 'server-only';
import type { Json } from '@/lib/supabase/types';
import { createServiceClient } from '@/lib/supabase/admin';
import { getObject, sha256Hex, signObject } from '@/lib/server/storage';
import { GEN_BUCKET, UPLOAD_BUCKET } from '@/lib/server/gen/storage';
import { dubVideo, elevenFetch, labSpeak, VOICE_MAP } from '@/lib/server/gen/elevenlabs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { putObject } from '@/lib/server/storage';
import { runFfmpeg } from '@/lib/server/compose/ffmpeg';
import { guardDub } from '@/lib/server/gen/dub-guard';
import { applyWatermark } from '@/lib/server/gen/watermark';
import { sniff } from '@/lib/server/media/sniff';
import { DUB_MODEL } from '@/lib/catalog/dub';
import { DUB_LIBRARY_VOICES } from '@/lib/catalog/dub-voice';
import type { GenRequest } from '@/lib/server/gen/types';

/**
 * Dubbing diagnostics on the live server (service role only), like the SFX self-test: a `job_requests` row 'dub-lab'
 * plus app_settings `selftest.dub` = { userId (an active admin), inspect?: generation ids, account?: true, runs?: Run[] }.
 * `inspect` signs 30-minute links to the source video and the dubbed result of the admin's OWN dubs (nobody else's),
 * so a dub can be checked by ear and by pitch; `account` reads the ElevenLabs plan's voice slots (dubbing clones
 * each speaker into a voice). The result goes to app_settings `selftest.dub.result`, which only the service role reads.
 */
type Lab = { userId?: string; inspect?: unknown; account?: boolean; runs?: unknown; archive?: boolean; watermark?: unknown };

/**
 * `watermark`: the free-plan watermark (flag gen.watermark) on this server, on real VINOM videos from public/samples,
 * through the exact function and ffmpeg settings the engine uses (applyWatermark with the sniffed size). Reports
 * whether it was applied, how long it took and the memory used; the result is kept in uploads/ops/dublab/.
 */
const WM_SAMPLE = /^\/samples\/(videos|product-ad)\/[a-z0-9-]{1,48}\.mp4$/;
async function watermarkRuns(paths: string[]) {
  const out: Record<string, unknown>[] = [];
  for (const path of paths.filter((p) => WM_SAMPLE.test(p)).slice(0, 3)) {
    const bytes = await publicFile(path.slice(1));
    const dims = sniff(bytes);
    const rss0 = process.memoryUsage().rss;
    const t0 = Date.now();
    const r = await applyWatermark('video', bytes, dims ? { width: dims.width, height: dims.height } : undefined);
    const ms = Date.now() - t0;
    const id = `${new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14)}-wm`;
    const stored = await putObject(UPLOAD_BUCKET, `ops/dublab/${id}-${path.split('/').pop()}`, r.bytes, 'video/mp4', { upsert: true });
    out.push({ path, width: dims?.width, height: dims?.height, applied: r.applied, ms, inBytes: bytes.length, outBytes: r.bytes.length, rssMB: Math.round(process.memoryUsage().rss / 1e6), rssDeltaMB: Math.round((process.memoryUsage().rss - rss0) / 1e6), result: await signObject(UPLOAD_BUCKET, stored, 7200) });
  }
  return out;
}

/**
 * `archive`: the two dubbing test files of 2026-12-19 were left in the PUBLIC site-media bucket. They move to the
 * private uploads bucket (ops/archive/…, reachable only by a signed link), nothing else: the list is fixed here.
 * The public copy is removed only after the private copy is read back and matches byte for byte (sha-256).
 */
export const ARCHIVE_PUBLIC_TEST_FILES = ['v1/test-dub-src.mp4', 'v1/test-dub-out.mp4'] as const;
const PUBLIC_BUCKET = 'site-media';

async function archivePublicTests() {
  const db = createServiceClient();
  const out: Record<string, unknown>[] = [];
  for (const path of ARCHIVE_PUBLIC_TEST_FILES) {
    const { data } = await db.storage.from(PUBLIC_BUCKET).download(path);
    if (!data) { out.push({ path, status: 'not in public bucket' }); continue; }
    const bytes = new Uint8Array(await data.arrayBuffer());
    const stored = await putObject(UPLOAD_BUCKET, `ops/archive/${PUBLIC_BUCKET}/${path}`, bytes, 'video/mp4', { upsert: true });
    const back = await getObject(UPLOAD_BUCKET, stored);
    const same = !!back && back.length === bytes.length && sha256Hex(back) === sha256Hex(bytes);
    if (!same) { out.push({ path, stored, status: 'copy did not match: public file kept' }); continue; }
    const { error } = await db.storage.from(PUBLIC_BUCKET).remove([path]);
    out.push({ path, stored, bytes: bytes.length, status: error ? `copied, public removal failed: ${error.message}` : 'moved', privateLink: await signObject(UPLOAD_BUCKET, stored, 1800) });
  }
  return out;
}
/**
 * `runs`: real dubs through the guarded pipeline (lib/server/gen/dub-guard.ts), charged to nobody: each source is
 * one of our library voices over its portrait (`voice`, optional `music` under it, `sec` long), or a public sample
 * video (`source`, site-media or a fresh Replicate result). Files go to uploads/ops/dublab/ (no user's folder).
 */
type Run = { voice?: string; source?: string; target?: string; sourceLang?: string; sec?: number; music?: boolean; keepBackground?: boolean; forceLibrary?: boolean; keyterms?: boolean; say?: Say };
/** `say`: one sentence of speech through the site's own speech path and key, with or without our pronunciation dictionary. */
type Say = { voice?: string; text?: string; model?: string; pronunciation?: boolean };
const SAY_MODELS = ['eleven_flash_v2_5', 'eleven_v3', 'eleven_multilingual_v2'];

async function sayRun(run: Run, id: string) {
  const s = run.say ?? {};
  const model = SAY_MODELS.includes(String(s.model)) ? String(s.model) : 'eleven_flash_v2_5';
  const r = await labSpeak(String(s.voice ?? ''), String(s.text ?? ''), model, s.pronunciation === true);
  const out = await putObject(UPLOAD_BUCKET, `ops/dublab/${id}-say.mp3`, r.bytes, r.mime, { upsert: true });
  return { run, result: await signObject(UPLOAD_BUCKET, out, 7200), meta: { dictionary: r.dictionary, chars: r.chars, model } };
}
/** the site's own sample videos, by path (flat names only) */
const SAMPLE = /^\/samples\/videos\/[a-z0-9-]{1,48}\.mp4$/;
const SOURCES = [/^https:\/\/replicate\.delivery\//, /^https:\/\/jbtlawklmzmdbatrnxlw\.supabase\.co\/storage\/v1\/object\/public\/site-media\//];

async function publicFile(rel: string): Promise<Uint8Array> {
  try {
    return new Uint8Array(await readFile(join(process.cwd(), 'public', rel)));
  } catch {
    const r = await fetch(`https://vinomai.com/${rel}`, { signal: AbortSignal.timeout(60_000) });
    if (!r.ok) throw new Error(`${rel}: ${r.status}`);
    return new Uint8Array(await r.arrayBuffer());
  }
}

/** A still talking clip: the voice's portrait with its own sample (and quiet music under it, if asked). */
async function talkClip(voice: string, sec: number, music: boolean): Promise<Uint8Array> {
  const name = voice.replace(/^vn-/, '');
  const dir = await mkdtemp(join(tmpdir(), 'vinom-dublab-'));
  try {
    const img = join(dir, 'p.webp');
    const aud = join(dir, 'v.mp3');
    const out = join(dir, 'o.mp4');
    await writeFile(img, await publicFile(`samples/voices/${name}.v1.webp`));
    await writeFile(aud, await publicFile(`samples/voices/${name}.v1.mp3`));
    const args = ['-hide_banner', '-loglevel', 'error', '-y', '-filter_threads', '2', '-loop', '1', '-i', img, '-i', aud];
    if (music) {
      const m = join(dir, 'm.mp3');
      await writeFile(m, await publicFile('samples/audio/music-ambient.mp3'));
      args.push('-i', m, '-filter_complex', '[2:a]volume=0.3[m];[1:a][m]amix=inputs=2:duration=first[a]', '-map', '0:v', '-map', '[a]');
    }
    args.push('-t', String(sec), '-vf', 'scale=512:512,format=yuv420p', '-r', '25', '-c:v', 'libx264', '-preset', 'veryfast', '-threads', '2', '-x264-params', 'rc-lookahead=10', '-c:a', 'aac', '-b:a', '128k', '-shortest', out);
    await runFfmpeg(args, 120_000);
    return new Uint8Array(await readFile(out));
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

async function oneRun(run: Run, i: number) {
  const t0 = Date.now();
  const id = `${new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14)}-${i}`;
  if (run.say) return sayRun(run, id);
  const sec = Math.min(30, Math.max(3, Number(run.sec ?? 10)));
  let src: string | null;
  if (run.source && SAMPLE.test(String(run.source))) {
    // one of the site's own public sample clips (e.g. a new dubbing sample): stored and signed like a talking clip
    const stored = await putObject(UPLOAD_BUCKET, `ops/dublab/${id}-src.mp4`, await publicFile(String(run.source).slice(1)), 'video/mp4', { upsert: true });
    src = await signObject(UPLOAD_BUCKET, stored, 7200);
  } else if (run.source) {
    if (!SOURCES.some((r) => r.test(String(run.source)))) return { run, error: 'source not allowed' };
    src = String(run.source);
  } else {
    if (!run.voice || !DUB_LIBRARY_VOICES.includes(run.voice)) return { run, error: 'unknown voice' };
    const stored = await putObject(UPLOAD_BUCKET, `ops/dublab/${id}-src.mp4`, await talkClip(run.voice, sec, run.music === true), 'video/mp4', { upsert: true });
    src = await signObject(UPLOAD_BUCKET, stored, 7200);
  }
  if (!src) return { run, error: 'no source link' };
  const req = {
    generationId: `dublab-${id}`, tool: 'audio.dub', model: DUB_MODEL, kind: 'video', prompt: '',
    params: { sourceLang: run.sourceLang ?? 'auto', targetLang: run.target ?? 'en-us', keepBackground: run.keepBackground !== false, voiceGuard: true, duration: sec, ...(run.keyterms ? { dubKeyterms: true } : {}) },
    inputs: [{ kind: 'video', url: src }],
  } as unknown as GenRequest;
  const { file, meta } = await guardDub(req, (o) => dubVideo(req, o), elevenFetch, VOICE_MAP, { forceLibrary: run.forceLibrary === true });
  const out = await putObject(UPLOAD_BUCKET, `ops/dublab/${id}-out.mp4`, file.bytes, file.mime, { upsert: true });
  return { run, source: src, result: await signObject(UPLOAD_BUCKET, out, 7200), meta, ms: Date.now() - t0 };
}

async function inspect(userId: string, ids: string[]) {
  const db = createServiceClient();
  const out: Record<string, unknown>[] = [];
  for (const id of ids.slice(0, 5)) {
    const { data: g } = await db.from('generations').select('id, user_id, tool, params, inputs, outputs, status, created_at').eq('id', id).maybeSingle();
    if (!g || g.user_id !== userId || g.tool !== 'audio.dub') { out.push({ id, error: 'not an own dub' }); continue; }
    const inputs = (g.inputs ?? []) as { ref?: string; kind?: string }[];
    const assetId = inputs.find((i) => i.kind === 'video')?.ref?.replace(/^asset:/, '');
    const { data: a } = assetId ? await db.from('assets').select('source, storage_path, user_id').eq('id', assetId).maybeSingle() : { data: null };
    const src = a && a.user_id === userId ? await signObject(a.source === 'upload' ? UPLOAD_BUCKET : GEN_BUCKET, a.storage_path, 1800) : null;
    const outs = (g.outputs ?? []) as { path?: string }[];
    const res = outs[0]?.path ? await signObject(GEN_BUCKET, outs[0].path, 1800) : null;
    out.push({ id, params: g.params, created: g.created_at, source: src, result: res });
  }
  return out;
}

async function account() {
  const r = await elevenFetch('/user/subscription', { method: 'GET' });
  const s = r.ok ? ((await r.json()) as Record<string, unknown>) : { status: r.status };
  const pick = (k: string) => s[k] as Json;
  const v = await elevenFetch('/voices?show_legacy=false', { method: 'GET' });
  const voices = v.ok ? (((await v.json()) as { voices?: { category?: string }[] }).voices ?? []) : [];
  const byCategory: Record<string, number> = {};
  for (const x of voices) byCategory[x.category ?? '?'] = (byCategory[x.category ?? '?'] ?? 0) + 1;
  return {
    tier: pick('tier'), voice_limit: pick('voice_limit'), voice_slots_used: pick('voice_slots_used'), professional_voice_limit: pick('professional_voice_limit'),
    can_use_instant_voice_cloning: pick('can_use_instant_voice_cloning'), character_count: pick('character_count'), character_limit: pick('character_limit'), voices: byCategory,
  };
}

let running = false;
/** Ops ticker: run one queued dubbing diagnostic, if the service role asked for one. */
export async function takeAndRunDubLab(): Promise<boolean> {
  if (running) return false;
  const db = createServiceClient();
  const { data: taken } = await db.from('job_requests').delete().eq('job', 'dub-lab').select('job');
  if (!taken?.length) return false;
  running = true;
  try {
    const { data: s } = await db.from('app_settings').select('value').eq('key', 'selftest.dub').maybeSingle();
    const q = (s?.value ?? {}) as Lab;
    const { data: p } = q.userId ? await db.from('profiles').select('role, status').eq('user_id', q.userId).maybeSingle() : { data: null };
    let out: Record<string, unknown>;
    if (!q.userId || p?.role !== 'admin' || p?.status !== 'active') out = { error: 'needs an active admin userId' };
    else {
      out = {};
      const ids = Array.isArray(q.inspect) ? q.inspect.filter((x): x is string => typeof x === 'string') : [];
      if (ids.length) out.inspect = await inspect(q.userId, ids).catch((e) => ({ error: e instanceof Error ? e.message.slice(0, 200) : String(e) }));
      if (Array.isArray(q.watermark)) out.watermark = await watermarkRuns(q.watermark.filter((x): x is string => typeof x === 'string')).catch((e) => ({ error: e instanceof Error ? e.message.slice(0, 200) : String(e) }));
      if (q.archive === true) out.archive = await archivePublicTests().catch((e) => ({ error: e instanceof Error ? e.message.slice(0, 200) : String(e) }));
      if (q.account) out.account = await account().catch((e) => ({ error: e instanceof Error ? e.message.slice(0, 200) : String(e) }));
      const runs = Array.isArray(q.runs) ? (q.runs as Run[]).slice(0, 6) : [];
      if (runs.length) {
        const done: unknown[] = [];
        for (let i = 0; i < runs.length; i++) {
          done.push(await oneRun(runs[i], i).catch((e) => ({ run: runs[i], error: e instanceof Error ? e.message.slice(0, 300) : String(e) })));
          // progress after each run (a run takes a minute or two)
          await db.from('app_settings').upsert({ key: 'selftest.dub.result', value: { at: new Date().toISOString(), partial: true, runs: done } as unknown as Json });
        }
        out.runs = done;
      }
    }
    await db.from('app_settings').upsert({ key: 'selftest.dub.result', value: { at: new Date().toISOString(), ...out } as unknown as Json });
    console.log('[ops] dub-lab done');
    return true;
  } finally {
    running = false;
  }
}
