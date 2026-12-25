import 'server-only';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mp4Info, sniff } from '@/lib/server/media/sniff';
import { runFfmpeg } from '@/lib/server/compose/ffmpeg';
import { classifyImageSafety, featureOn, noteSafetyUnavailable, recordSafetyBlock, type SafetyPoint } from './agents';
import type { MediaKind } from './types';

/**
 * Server-side image safety (Acceptable Use Policy 2.8: pornographic and sexually explicit content is banned).
 * One Claude Haiku vision check per image; videos are checked on one middle frame (ffmpeg).
 *
 * Fail mode: CLOSED (switch safety.fail_closed, on). When the check cannot run (daily Claude cap, Anthropic outage,
 * missing key, a file sharp/ffmpeg cannot decode) the check is tried once more; if it still cannot run, an upload is
 * refused (nothing stored, nothing charged) and a result is not delivered (the generation fails and its credits are
 * refunded). One admin alert per day is raised either way. With the switch off it falls back to the old fail-open
 * behaviour. The provider's own safety filters and the prompt moderator still apply. Audio is not checked.
 *
 * Dec 2026 outage: on Hostinger the process may start only a few threads. ffmpeg's default (one thread per CPU for
 * the decoder, the scaler and the MJPEG encoder) failed with "ff_frame_thread_encoder_init failed", so no video frame
 * could be made and every video upload/result from 22 to 25 Dec went unchecked. Frames are now made single-threaded
 * (frameGrabArgs) and the missed files were queued in safety_rescans.
 */
export type SafetyOutcome =
  | { blocked: false; checked: boolean; failClosed: boolean }
  | { blocked: true; category: string };

/** Upload refused because the check could not run (fail closed). Shown in Arabic via lib/api/server-messages.ts. */
export const UPLOAD_UNCHECKED_MESSAGE = 'We could not run the safety check on this file right now, so it was not uploaded and nothing was charged. Please try again in a minute.';
/** Result held back because the check could not run (fail closed). */
export const RESULT_UNCHECKED_MESSAGE = 'We could not run the safety check on the result, so it was not delivered. Your credits were refunded. Please try again in a minute.';

/** Fail closed unless the owner turns the switch off. A switch that cannot be read counts as on. */
export const safetyFailClosed = () => featureOn('safety.fail_closed').catch(() => true);

/**
 * ffmpeg arguments for one small JPEG frame. Single-threaded on purpose: the host limits threads per process and
 * ffmpeg's defaults (a thread per CPU for decoding, scaling and the MJPEG encoder) fail there. One frame is fast anyway.
 */
export function frameGrabArgs(input: string, output: string, atSec: number, maxSide: number, quality: number): string[] {
  return ['-hide_banner', '-loglevel', 'error', '-threads', '1', '-filter_threads', '1', '-ss', atSec.toFixed(2), '-i', input, '-frames:v', '1',
    '-vf', `scale=${maxSide}:${maxSide}:force_original_aspect_ratio=decrease`, '-q:v', String(quality), '-threads', '1', '-y', output];
}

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
    const grab = (t: number) => runFfmpeg(frameGrabArgs(input, output, t, MAX_SIDE, 4), 30_000);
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
 * A file whose check could not run is tried once more. Blocked → recorded for the admin. `checked: false` means at
 * least one file is still unchecked: the caller refuses it when failClosed is true (see above).
 */
/** Wait before the one retry (tests set it to 0). */
export const safetyTiming = { retryMs: 1500 };

export async function checkMediaSafety(userId: string, point: SafetyPoint, ref: string | null, kind: MediaKind, files: Uint8Array[]): Promise<SafetyOutcome> {
  if (kind === 'audio' || !files.length) return { blocked: false, checked: false, failClosed: false };
  const one = async (bytes: Uint8Array) => {
    let jpeg: Uint8Array | null;
    try {
      jpeg = await safetyJpeg(kind, bytes);
    } catch (e) {
      console.warn('[safety] could not decode for the check', point, e instanceof Error ? e.message.slice(0, 160) : e);
      return null;
    }
    return jpeg ? classifyImageSafety(userId, ref, jpeg) : null;
  };
  const list = files.slice(0, 8);
  let verdicts = await Promise.all(list.map(one));
  if (verdicts.some((v) => v === null)) {
    await new Promise((r) => setTimeout(r, safetyTiming.retryMs));
    verdicts = await Promise.all(list.map((b, i) => (verdicts[i] === null ? one(b) : Promise.resolve(verdicts[i]))));
  }
  const hit = verdicts.find((v) => v?.explicit || v?.minor_sexual);
  if (hit) {
    console.warn('[safety] blocked', { point, user: userId.slice(0, 8), category: hit.category, ref });
    await recordSafetyBlock(userId, point, hit.category, ref);
    return { blocked: true, category: hit.category };
  }
  const checked = verdicts.every((v) => v !== null);
  if (checked) return { blocked: false, checked: true, failClosed: false };
  const failClosed = await safetyFailClosed();
  await noteSafetyUnavailable(point, ref, failClosed);
  return { blocked: false, checked: false, failClosed };
}
