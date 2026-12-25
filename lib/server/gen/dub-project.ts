import 'server-only';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runFfmpeg } from '@/lib/server/compose/ffmpeg';
import { ProviderError, classifyHttp, type GenRequest } from './types';

/**
 * Dubbing through ElevenLabs' dubbing projects (flag audio.dub_keyterms).
 *
 * Why: the older one-call dubbing has no way to protect a name. It heard «فينوم» and translated our own brand as
 * "Venom", "Noom" or "Phenom". A project takes `keyterms`, which bias both the transcription and the translation
 * toward the given names: in the live test the same clip came back "I'm from Vinom". A pronunciation dictionary
 * cannot help here (the dubbing endpoints do not take one; text-to-speech does, see pronunciation.ts).
 *
 * Used only where the brand went wrong and nothing else is lost: a target written in Latin letters (Arabic targets
 * keep the older call, which takes the Gulf/Egyptian/Levantine/Maghrebi accent), with the background kept (a
 * project always keeps it). The project gives the dubbed soundtrack (lossless); for a video it is put back on the
 * original picture here with ffmpeg (picture copied, not re-encoded).
 */

export const BRAND_KEYTERMS = ['VINOM'];

/** Our language ids → the project's BCP-47 tags (a region tag must be a dialect the dubbing model supports). */
const TAGS: Record<string, string> = { 'en-us': 'en-US', 'en-gb': 'en-GB', fr: 'fr', es: 'es', de: 'de', tr: 'tr', ur: 'ur', hi: 'hi', id: 'id' };
const SOURCE_TAGS: Record<string, string> = { ar: 'ar', en: 'en', fr: 'fr', es: 'es', de: 'de', tr: 'tr', ur: 'ur', hi: 'hi', id: 'id' };

/** The project route is used for this request (the flag is checked by the caller). */
export function useDubProject(req: GenRequest): boolean {
  const target = String(req.params.targetLang ?? '');
  return req.params.keepBackground !== false && !target.startsWith('ar') && Boolean(TAGS[target]);
}

export function projectTarget(targetLang: string): { tag: string; base: string } | null {
  const tag = TAGS[targetLang];
  return tag ? { tag, base: tag.split('-')[0] } : null;
}

type ElevenFetch = (path: string, init: RequestInit) => Promise<Response>;
type DubFile = { bytes: Uint8Array; mime: string };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const MAX_OUT = 50 * 1024 * 1024;

async function fail(res: Response, what: string): Promise<never> {
  const text = (await res.text().catch(() => '')).slice(0, 300);
  // same rules as the rest of the ElevenLabs adapter: no credits → no_balance; a refused request → the job fails
  // with a refund and no provider cooldown; anything else by status
  if (/quota_exceeded|insufficient|credits/i.test(text)) throw new ProviderError('no_balance', 'elevenlabs', text, res.status);
  if (res.status < 500 && /paid_plan_required|missing_permissions|not available on your subscription|unsupported|language|closed-beta/i.test(text)) {
    throw new ProviderError('invalid_input', 'elevenlabs', `${what}: ${text}`, res.status);
  }
  throw classifyHttp('elevenlabs', res.status, `${what}: ${text}`);
}

async function create(eleven: ElevenFetch, src: string, source: string, tag: string, noClone: boolean, name: string): Promise<Response> {
  const form = new FormData();
  form.set('source_url', src);
  if (source !== 'auto' && SOURCE_TAGS[source]) form.set('source_language', SOURCE_TAGS[source]);
  form.set('target_language', tag);
  for (const k of BRAND_KEYTERMS) form.append('keyterms', k);
  form.set('disable_voice_cloning', noClone ? 'true' : 'false');
  form.set('reference', name);
  return eleven('/dubbing/project', { method: 'POST', body: form });
}

/** Same contract as dubVideo: the dubbed file (video when the input had a picture), or a ProviderError. */
export async function dubViaProject(req: GenRequest, eleven: ElevenFetch, opts: { noClone?: boolean } = {}): Promise<DubFile> {
  const src = req.inputs.find((i) => i.kind === 'video')?.url;
  const target = projectTarget(String(req.params.targetLang ?? ''));
  const source = String(req.params.sourceLang ?? 'auto').split('-')[0];
  if (!src || !target) throw new ProviderError('invalid_input', 'elevenlabs', 'dub input');
  const name = `vinom-${req.generationId.slice(0, 18)}`;
  let res = await create(eleven, src, source, target.tag, opts.noClone === true, name);
  if (!res.ok && res.status >= 400 && res.status < 500 && target.tag !== target.base && /target_language|dialect|language/i.test(await res.clone().text())) {
    // a refused dialect tag is a validation error (nothing created, nothing charged): dub in the base language
    console.warn('[gen] dub project dialect not accepted, using the base language:', target.tag);
    res = await create(eleven, src, source, target.base, opts.noClone === true, name);
  }
  if (!res.ok) await fail(res, 'dub project');
  const project = (await res.json()) as { project_id?: string };
  const id = project.project_id;
  if (!id) throw new ProviderError('unavailable', 'elevenlabs', 'no dubbing project id');
  try {
    const seconds = Number(req.params.duration) || 60;
    const until = Date.now() + Math.min(12 * 60_000, Math.max(150_000, seconds * 6000));
    let audioUrl = '';
    for (;;) {
      await sleep(5000);
      const st = await eleven(`/dubbing/project/${id}/language`, { method: 'GET' });
      if (!st.ok) await fail(st, 'dub project status');
      const body = (await st.json()) as { languages?: { status?: string; error?: unknown; outputs?: { lossless_audio?: string } | null }[] };
      const lang = body.languages?.[0];
      if (lang?.status === 'completed' && lang.outputs?.lossless_audio) { audioUrl = lang.outputs.lossless_audio; break; }
      if (lang?.status === 'failed') throw new ProviderError('invalid_input', 'elevenlabs', `dub failed: ${JSON.stringify(lang.error ?? '').slice(0, 200)}`);
      const p = await eleven(`/dubbing/project/${id}`, { method: 'GET' }).then((r) => (r.ok ? r.json() : null)).catch(() => null) as { status?: string; error?: unknown } | null;
      if (p?.status === 'failed') throw new ProviderError('invalid_input', 'elevenlabs', `dub failed: ${JSON.stringify(p.error ?? '').slice(0, 200)}`);
      if (Date.now() > until) throw new ProviderError('invalid_input', 'elevenlabs', 'dub took too long');
    }
    const audio = await fetch(audioUrl, { signal: AbortSignal.timeout(120_000) });
    if (!audio.ok) throw new ProviderError('unavailable', 'elevenlabs', `dub file ${audio.status}`);
    const flac = new Uint8Array(await audio.arrayBuffer());
    if (!flac.length || flac.length > 4 * MAX_OUT) throw new ProviderError('invalid_input', 'elevenlabs', 'dubbed file size');
    const video = await fetch(src, { signal: AbortSignal.timeout(120_000) });
    if (!video.ok) throw new ProviderError('unavailable', 'elevenlabs', `dub source ${video.status}`);
    return await putSoundtrack(new Uint8Array(await video.arrayBuffer()), flac);
  } finally {
    const del = await eleven(`/dubbing/project/${id}`, { method: 'DELETE' }).catch(() => null);
    if (!del?.ok) console.warn('[gen] dubbing project not deleted', req.generationId, id, del?.status ?? 'network');
  }
}

/** ffmpeg arguments: the original picture (copied) with the dubbed soundtrack; audio-only input → MP3. */
export function soundtrackArgs(input: string, audio: string, out: string, hasVideo: boolean): string[] {
  return hasVideo
    ? ['-hide_banner', '-loglevel', 'error', '-y', '-i', input, '-i', audio, '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k', '-shortest', '-movflags', '+faststart', '-threads', '2', out]
    : ['-hide_banner', '-loglevel', 'error', '-y', '-i', audio, '-c:a', 'libmp3lame', '-b:a', '160k', '-threads', '2', out];
}

async function putSoundtrack(source: Uint8Array, flac: Uint8Array): Promise<DubFile> {
  const dir = await mkdtemp(join(tmpdir(), 'vdub-'));
  try {
    await writeFile(join(dir, 'in'), source);
    await writeFile(join(dir, 'dub.flac'), flac);
    try {
      await runFfmpeg(soundtrackArgs(join(dir, 'in'), join(dir, 'dub.flac'), join(dir, 'out.mp4'), true), 180_000);
      const bytes = new Uint8Array(await readFile(join(dir, 'out.mp4')));
      if (bytes.length && bytes.length <= MAX_OUT) return { bytes, mime: 'video/mp4' };
    } catch {
      // no picture in the input (an audio file): the soundtrack alone
    }
    await runFfmpeg(soundtrackArgs(join(dir, 'in'), join(dir, 'dub.flac'), join(dir, 'out.mp3'), false), 180_000);
    const bytes = new Uint8Array(await readFile(join(dir, 'out.mp3')));
    if (!bytes.length || bytes.length > MAX_OUT) throw new ProviderError('invalid_input', 'elevenlabs', 'dubbed file size');
    return { bytes, mime: 'audio/mpeg' };
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}
