import 'server-only';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mp4Info, sniff } from '@/lib/server/media/sniff';
import { runFfmpeg } from '@/lib/server/compose/ffmpeg';
import { frameGrabArgs } from './safety';
import { createServiceClient } from '@/lib/supabase/admin';
import { getObject, putObject } from '@/lib/server/storage';
import { GEN_BUCKET } from './storage';
import { featureOn } from './agents';

/** Switch `media.video_posters` (on by default; off = no new posters, existing ones are still shown). */
export const postersOn = () => featureOn('media.video_posters').catch(() => false);

/**
 * Video posters (cover images). A video card shows its poster until it plays, so History never shows a black
 * box while the clip loads, and a video whose link was refreshed keeps a picture on screen.
 *
 * Made once, when the result is stored (and for older videos by the cron backfill), saved next to the video
 * (`<user>/<gen>/<n>.poster.jpg`, same storage as the video) and recorded on the output as `thumbPath`.
 * A poster that cannot be made never fails the generation: the output is marked `posterTried` and the card
 * falls back to the video's own first frame.
 */

/** Longest side of a poster: sharp in a 5-column grid on a 2× screen, small enough to load at once (~60–120 KB). */
export const POSTER_MAX_SIDE = 960;

/** When to take the frame: early (AI clips start on their start frame) but past a fade-in from black. */
export function posterTime(durationSec: number | undefined): number {
  if (!durationSec || !Number.isFinite(durationSec) || durationSec <= 0) return 0.5;
  return Math.min(1, durationSec / 4);
}

/** One JPEG frame of a video (ffmpeg). */
export async function videoPosterJpeg(bytes: Uint8Array): Promise<Uint8Array> {
  const dir = await mkdtemp(join(tmpdir(), 'vinom-poster-'));
  try {
    const input = join(dir, `in.${sniff(bytes)?.ext ?? 'mp4'}`);
    const output = join(dir, 'poster.jpg');
    await writeFile(input, bytes);
    const grab = (t: number) => runFfmpeg(frameGrabArgs(input, output, t, POSTER_MAX_SIDE, 3), 30_000); // single-threaded: see safety.ts
    await grab(posterTime(mp4Info(bytes).durationSec));
    let jpg = await readFile(output).catch(() => null);
    if (!jpg?.length) { await grab(0); jpg = await readFile(output); } // shorter than it said: the first frame
    return new Uint8Array(jpg);
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}

/** The poster's stored path for one video output (`0.mp4` → `0.poster.jpg`, `r2:` kept). */
export function posterPathFor(videoPath: string): string {
  const prefix = videoPath.startsWith('r2:') ? 'r2:' : '';
  const bare = prefix ? videoPath.slice(3) : videoPath;
  const dot = bare.lastIndexOf('.');
  const slash = bare.lastIndexOf('/');
  return `${prefix}${dot > slash ? bare.slice(0, dot) : bare}.poster.jpg`;
}

/** Make and store a poster for a stored video; the stored path, or null when it could not be made. */
export async function makePoster(videoPath: string, bytes: Uint8Array): Promise<string | null> {
  try {
    const jpg = await videoPosterJpeg(bytes);
    const target = posterPathFor(videoPath);
    // the poster goes where the video is (putObject picks R2 or Supabase by the current driver; the returned path says which)
    return await putObject(GEN_BUCKET, target.replace(/^r2:/, ''), jpg, 'image/jpeg', { upsert: true });
  } catch (e) {
    console.warn('[poster] not made', videoPath.slice(-60), e instanceof Error ? e.message.slice(0, 160) : e);
    return null;
  }
}

type StoredOut = { kind?: string; path?: string; thumbPath?: string; posterTried?: boolean } & Record<string, unknown>;

/** Outputs that still need a poster: videos with a file, no poster, and no earlier failed attempt. */
export function needsPoster(o: StoredOut | null | undefined): boolean {
  return !!o && o.kind === 'video' && typeof o.path === 'string' && !!o.path && !o.thumbPath && !o.posterTried;
}

/**
 * Older videos (made before posters existed, or by a path that stores without one): a few per cron run,
 * newest first, so History fills in without a burst of downloads. Returns how many outputs were handled.
 */
export async function backfillPosters(limit = 3): Promise<number> {
  if (!(await postersOn())) return 0;
  const sb = createServiceClient();
  const { data, error } = await sb
    .from('generations')
    .select('id, outputs')
    .eq('status', 'succeeded')
    .is('deleted_at', null)
    // a JSON string: postgrest-js turns an array into a Postgres array literal ({[object Object]}) and the query fails
    .contains('outputs', JSON.stringify([{ kind: 'video' }]))
    .is('outputs->0->>thumbPath', null)
    .is('outputs->0->>posterTried', null)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) { console.warn('[posters] backfill query failed', error.message?.slice(0, 160)); return -1; }
  if (!data) return 0;
  let done = 0;
  for (const row of data) {
    const outs = ((row.outputs as StoredOut[] | null) ?? []).map((o) => ({ ...o }));
    let changed = false;
    for (const o of outs) {
      if (!needsPoster(o)) continue;
      const bytes = await getObject(GEN_BUCKET, o.path as string).catch(() => null);
      const thumb = bytes ? await makePoster(o.path as string, bytes) : null;
      if (thumb) o.thumbPath = thumb; else o.posterTried = true;
      changed = true;
      done += 1;
    }
    if (changed) await sb.from('generations').update({ outputs: outs as never }).eq('id', row.id);
  }
  return done;
}
