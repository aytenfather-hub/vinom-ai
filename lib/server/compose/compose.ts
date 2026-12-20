import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { concatList, endCardArgs, finalArgs, shotArgs, totalLength, type AdAspect, type EncodeOpts } from './ad-args';
import { probe, runFfmpeg } from './ffmpeg';

export interface ComposeInput {
  shots: { file: string; from: number; to: number }[];
  endCard?: string | null;
  music?: string | null;
  aspects: AdAspect[];
  /** PNG of the VINOM mark, already sized for the frame (free plan) */
  watermark?: (aspect: AdAspect) => Promise<string | null>;
  dir: string;
  enc?: EncodeOpts;
}

export interface ComposeOutput { aspect: AdAspect; file: string; sec: number; w: number; h: number }

/**
 * Local files in, one MP4 per aspect out (H.264 high + AAC 192k, 30 fps, faststart).
 * Segments are encoded one at a time to keep memory low on a small server.
 */
export async function composeAd(input: ComposeInput): Promise<ComposeOutput[]> {
  if (!input.shots.length) throw new Error('no shots');
  const info = await Promise.all(input.shots.map((s) => probe(s.file)));
  info.forEach((p, i) => { if (!p.w || !p.h) throw new Error(`shot ${i + 1}: unreadable video`); });
  const card = input.endCard ? await probe(input.endCard) : null;
  if (input.endCard && (!card?.w || !card.h)) throw new Error('end card: unreadable image');
  const total = totalLength(input.shots, !!input.endCard);
  const out: ComposeOutput[] = [];
  for (const aspect of input.aspects) {
    const tag = aspect.replace(':', 'x');
    const mark = input.watermark ? await input.watermark(aspect) : null;
    const segs: string[] = [];
    for (const [i, s] of input.shots.entries()) {
      const f = join(input.dir, `${tag}-s${i}.mp4`);
      await runFfmpeg(shotArgs({ ...s, srcW: info[i].w, srcH: info[i].h, first: i === 0 }, aspect, f, mark ?? undefined, input.enc));
      segs.push(f);
    }
    if (input.endCard && card) {
      const f = join(input.dir, `${tag}-end.mp4`);
      await runFfmpeg(endCardArgs(input.endCard, card.w, card.h, aspect, f, mark ?? undefined, input.enc));
      segs.push(f);
    }
    const list = join(input.dir, `${tag}.txt`);
    await writeFile(list, concatList(segs));
    const file = join(input.dir, `ad-${tag}.mp4`);
    await runFfmpeg(finalArgs(list, input.music ?? null, total, file));
    const p = await probe(file);
    out.push({ aspect, file, sec: p.sec || total, w: p.w, h: p.h });
  }
  return out;
}
