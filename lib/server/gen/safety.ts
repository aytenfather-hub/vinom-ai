import 'server-only';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mp4Info, sniff } from '@/lib/server/media/sniff';
import { runFfmpeg } from '@/lib/server/compose/ffmpeg';
import { classifyImageSafety, noteSafetyUnavailable, recordSafetyBlock, type SafetyPoint } from './agents';
import type { MediaKind } from './types';

/**
 * Server-side image safety (Acceptable Use Policy 2.8: pornographic and sexually explicit content is banned).
 * One Claude Haiku vision check per image; videos are checked on one middle frame (ffmpeg).
 *
 * Fail mode: OPEN. When the check cannot run (daily Claude cap, Anthropic outage, missing key, a file sharp/ffmpeg
 * cannot decode) the upload / result goes through, a warning is logged and one admin alert per day is raised.
 * The provider's own safety filters and the prompt moderator still apply. Audio is not checked.
 */
export type SafetyOutcome =
  | { blocked: false; checked: boolean }
  | { blocked: true; category: string };

/** Text the user sees for a blocked upload (the browser shows it in Arabic via lib/api/server-messages.ts). */
export const UPLOAD_BLOCKED_MESSAGE = 'This file was not uploaded: sexual or nude content is not allowed (Acceptable Use Policy 2.8).';
/** Error stored on a generation whose result was blocked. */
export const RESULT_BLOCKED_MESSAGE = 'The result was blocked because it contained sexual or nude content, which is not allowed. Your credits were refunded.';

const MAX_SIDE = 768;

/** Small JPEG of an image (first frame of an animated one) for the classifier. */
export async function imageJpeg(bytes: Uint8Array): Promise<Uint8Array> {
  const sharp = (await import('sharp')).default;
  return new Uint8Array(await sharp(Buffer.from(bytes)).rotate().resize(MAX_SIDE, MAX_SIDE, { fit: 'inside', withoutEnlargement: true }).flatten({ background: '#ffffff' }).jpeg({ quality: 80 }).toBuffer());
}

/** One frame from the middle of a video as a small JPEG (ffmpeg, the binary the ad composer uses). */
export async function videoMiddleFrame(bytes: Uint8Array): Promise<Uint8Array> {
  const dir = await mkdtemp(join(tmpdir(), 'vinom-safety-'));
  try {
    const input = join(dir, `in.${sniff(bytes)?.ext ?? 'mp4'}`);
    const output = join(dir, 'frame.jpg');
    await writeFile(input, bytes);
    const sec = mp4Info(bytes).durationSec;
    const at = sec && sec > 0 ? sec / 2 : 0.5;
    const grab = (t: number) => runFfmpeg(['-hide_banner', '-loglevel', 'error', '-ss', t.toFixed(2), '-i', input, '-frames:v', '1',
      '-vf', `scale=${MAX_SIDE}:${MAX_SIDE}:force_original_aspect_ratio=decrease`, '-q:v', '4', '-y', output], 30_000);
    await grab(at);
    let frame = await readFile(output).catch(() => null);
    if (!frame?.length) { await grab(0); frame = await readFile(output); } // shorter than we thought: take the first frame
    return new Uint8Array(frame);
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}

/** JPEG to check for a file, or null for kinds that are not checked (audio). */
export async function safetyJpeg(kind: MediaKind, bytes: Uint8Array): Promise<Uint8Array | null> {
  if (kind === 'image') return imageJpeg(bytes);
  if (kind === 'video') return videoMiddleFrame(bytes);
  return null;
}

/**
 * Check files (an upload, or the outputs of one generation). Every image is checked (in parallel); a video on one frame.
 * Blocked → recorded for the admin. Could not run → fail open (see above).
 */
export async function checkMediaSafety(userId: string, point: SafetyPoint, ref: string | null, kind: MediaKind, files: Uint8Array[]): Promise<SafetyOutcome> {
  if (kind === 'audio' || !files.length) return { blocked: false, checked: false };
  const verdicts = await Promise.all(files.slice(0, 8).map(async (bytes) => {
    let jpeg: Uint8Array | null;
    try {
      jpeg = await safetyJpeg(kind, bytes);
    } catch (e) {
      console.warn('[safety] could not decode for the check', point, e instanceof Error ? e.message.slice(0, 160) : e);
      return null;
    }
    return jpeg ? classifyImageSafety(userId, ref, jpeg) : null;
  }));
  const hit = verdicts.find((v) => v?.explicit || v?.minor_sexual);
  if (hit) {
    console.warn('[safety] blocked', { point, user: userId.slice(0, 8), category: hit.category, ref });
    await recordSafetyBlock(userId, point, hit.category, ref);
    return { blocked: true, category: hit.category };
  }
  const checked = verdicts.every((v) => v !== null);
  if (!checked) await noteSafetyUnavailable(point, ref);
  return { blocked: false, checked };
}
