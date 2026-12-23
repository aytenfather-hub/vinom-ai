import { durationsFor, type ModelDef } from '@/lib/catalog/models';
import type { PriceTable } from '@/config/price-table';

/**
 * The example runs shown next to a model's price (pricing page, model page, /pricing.md). One place, so the three
 * always price the same run, a run the model can really make, and say whether sound is included.
 */

/** Models that price sound separately (Veo 3.1: `<res>:silent` prices). Their runs must say "with/without sound". */
export const pricesSound = (slug: string, table: PriceTable) =>
  Object.keys(table.modelBase[slug]?.res ?? {}).some((k) => k.endsWith(':silent'));

const nearest = (list: number[], target: number) => list.reduce((a, b) => (Math.abs(b - target) < Math.abs(a - target) ? b : a));

export interface VideoRun {
  duration: number;
  resolution: string;
  sound: boolean;
  /** true when the price depends on sound, so the label must name it */
  soundMatters: boolean;
}

/** A typical clip: the length nearest 5 s at 720p (or the model's first resolution), without sound. */
export function typicalVideoRun(m: ModelDef, table: PriceTable): VideoRun {
  const resolution = m.resolutions.includes('720p') ? '720p' : m.resolutions[0];
  const durs = durationsFor(m, resolution);
  return { duration: durs.length ? nearest(durs, 5) : 5, resolution, sound: false, soundMatters: pricesSound(m.slug, table) };
}

/** A longer clip: the length nearest 8 s at 1080p (or the model's best resolution), with sound if the model has it. */
export function longVideoRun(m: ModelDef, table: PriceTable): VideoRun {
  const resolution = m.resolutions.includes('1080p') ? '1080p' : m.resolutions[m.resolutions.length - 1];
  const durs = durationsFor(m, resolution);
  return { duration: durs.length ? nearest(durs, 8) : 8, resolution, sound: m.capabilities.includes('sound'), soundMatters: pricesSound(m.slug, table) };
}
