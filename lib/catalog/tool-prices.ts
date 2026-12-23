/**
 * The "from ✦ N" price on every tool card, worked out by quote() from the price table: never typed by hand.
 *
 * A tool's price is the cheapest of the runs its studio sends with the studio's own settings, over the models the
 * studio lets you pick. Anything billed by length is shown for EXAMPLE_SECONDS (5 s; the shortest a tool allows when
 * it starts higher), images for one image at the model's first size, voice for 100 characters.
 * The same functions price the cards on the server (live table) and in the browser (/api/catalog table).
 */
import { quote, type ToolId } from '@/config/pricing';
import { defaultPriceTable, editToolFrom, EDIT_FROM_SECONDS, type PriceTable } from '@/config/price-table';
import { models, type ModelDef } from './models';
import { typicalVideoRun } from './price-examples';
import { appJob } from './app-recipes';
import { CHARACTER_REF_CAP } from '@/lib/characters/prompt';

/** Prices on display are for a plan that can use every setting (a plan never changes a price, it only locks options). */
export const DISPLAY_CTX = { planId: 'ultimate', planMaxResolution: '4K', planBoostIncluded: true } as const;
export const EXAMPLE_SECONDS = EDIT_FROM_SECONDS;
/** Characters of text the voice tools are shown for (one billing unit). */
export const EXAMPLE_CHARS = 100;

/** Which models count as open: the code catalog by default; the server passes the live switches. */
export type IsOpen = (m: ModelDef) => boolean;
export const codeOpen: IsOpen = (m) => m.enabled && !m.comingSoon && !m.utility;

export interface PricedRun { tool: ToolId; params: Record<string, unknown> }

const pick = (isOpen: IsOpen, kind: ModelDef['kind'], ok: (m: ModelDef) => boolean) => models.filter((m) => m.kind === kind && isOpen(m) && ok(m));
const has = (cap: ModelDef['capabilities'][number]) => (m: ModelDef) => m.capabilities.includes(cap);

const imageRun = (m: ModelDef): PricedRun => ({ tool: 'image.create', params: { model: m.slug, resolution: m.resolutions?.[0] ?? '1K', numImages: 1 } });
const videoRun = (tool: ToolId, table: PriceTable) => (m: ModelDef): PricedRun => {
  const r = typicalVideoRun(m, table);
  return { tool, params: { model: m.slug, duration: r.duration, resolution: r.resolution, ...(tool === 'video.create' ? { sound: r.sound } : {}) } };
};
const appRun = (slug: string): PricedRun[] => {
  const j = appJob(slug, undefined, '');
  return j ? [{ tool: j.tool as ToolId, params: j.params as Record<string, unknown> }] : [];
};

/** The runs a tool's studio makes with its own settings (one per model it lets you pick). */
export function toolRuns(slug: string, table: PriceTable = defaultPriceTable, isOpen: IsOpen = codeOpen): PricedRun[] {
  const s = EXAMPLE_SECONDS;
  switch (slug) {
    case 'create-image': return pick(isOpen, 'image', has('text-to-image')).map(imageRun);
    case 'edit-image': return pick(isOpen, 'image', has('image-to-image')).map(imageRun);
    case 'character-image': return pick(isOpen, 'image', (m) => m.slug in CHARACTER_REF_CAP).map(imageRun);
    case 'product-shot': return appRun('product-shot');
    case 'portrait': return appRun('headshot');
    case 'create-video': return pick(isOpen, 'video', has('text-to-video')).map(videoRun('video.create', table));
    case 'image-to-video': return pick(isOpen, 'video', has('image-to-video')).map(videoRun('video.create', table));
    case 'start-end-frame': return pick(isOpen, 'video', has('start-end-frame')).map(videoRun('video.create', table));
    // the video studio's Edit tab: extend by 5 s at 720p, on the models its picker lists
    case 'edit-video': return pick(isOpen, 'video', (m) => has('video-edit')(m) || has('image-to-video')(m))
      .map((m) => ({ tool: 'video.edit', params: { model: m.slug, operation: 'extend', duration: s, resolution: '720p' } }));
    case 'motion-control': return [{ tool: 'video.motion', params: { model: 'wan-animate', duration: s, resolution: '720p' } }];
    case 'lip-sync': return [{ tool: 'video.lipsync', params: { model: 'kling-lip-sync', duration: s } }];
    // one ad (URL to Ad makes one ad per variant): the marketing studio's model and UGC format, 720p
    case 'ad-video':
    case 'url-to-ad': return [{ tool: 'mstudio.ad', params: { model: 'seedance-1-lite', adType: 'ugc', duration: s, resolution: '720p', aspectRatio: '9:16' } }];
    // one shot of the film studio, on any video model it offers
    case 'film': return pick(isOpen, 'video', (m) => m.slug !== 'wan-animate').map(videoRun('film.shot', table));
    case 'tts': return [{ tool: 'audio.tts', params: { model: 'eleven-flash-v2-5', chars: EXAMPLE_CHARS } }];
    case 'voice-clone': return [{ tool: 'audio.clone', params: { model: 'eleven-flash-v2-5', chars: EXAMPLE_CHARS } }];
    case 'music': return [{ tool: 'audio.music', params: { model: 'eleven-music', duration: s } }];
    case 'sfx': return [{ tool: 'audio.sfx', params: { model: 'eleven-sfx', duration: s, variations: 1 } }];
    case 'dubbing': return [{ tool: 'audio.dub', params: { duration: s } }];
    default: return [];
  }
}

const priceOf = (r: PricedRun, table: PriceTable) => {
  try { return quote(r.tool, r.params, DISPLAY_CTX, table).total; } catch { return null; }
};

/** The cheapest run of a tool, or null when nothing it can run is open. */
export function cheapestRun(slug: string, table: PriceTable = defaultPriceTable, isOpen: IsOpen = codeOpen): { run: PricedRun; total: number } | null {
  let best: { run: PricedRun; total: number } | null = null;
  for (const run of toolRuns(slug, table, isOpen)) {
    const total = priceOf(run, table);
    if (total !== null && (!best || total < best.total)) best = { run, total };
  }
  return best;
}

/** The "from ✦ N" of any tool card (edit tools: editToolFrom). 0 = no price to show. */
export function toolFromCost(slug: string, table: PriceTable = defaultPriceTable, isOpen: IsOpen = codeOpen): number {
  const edit = editToolFrom(slug, table);
  if (edit !== null) return edit;
  return cheapestRun(slug, table, isOpen)?.total ?? 0;
}

/** One run of a mini app, as its page prices it (real: the app's own model; demo: the flat app price). */
export function appFromCost(slug: string, real: boolean, table: PriceTable = defaultPriceTable): number {
  const j = real ? appJob(slug, undefined, '') : null;
  const run: PricedRun = j ? { tool: j.tool as ToolId, params: j.params as Record<string, unknown> } : { tool: 'apps.run', params: { app: slug } };
  return priceOf(run, table) ?? Number(table.toolBase['apps.run']?.perUnit ?? 0);
}

/** Training one character (a flat price per character). */
export const characterTrainCost = (table: PriceTable = defaultPriceTable) => priceOf({ tool: 'characters.train', params: { images: 5 } }, table) ?? 0;

/** An edit tool's price per unit, as the edit hub shows it ("from ✦ 2 / second"). Upscale Video: the 1080p upscaler. */
export function editToolUnit(slug: string, table: PriceTable = defaultPriceTable): { perUnit: number; unit: string } | null {
  if (slug === 'upscale-video') {
    const m = table.modelBase['topaz-video-upscale'];
    const per = m?.res?.['1080p']?.perUnit ?? m?.perUnit;
    return per == null ? null : { perUnit: Number(per), unit: 'second' };
  }
  const tb = table.toolBase[`edit.${slug}`];
  return tb ? { perUnit: Number(tb.perUnit), unit: tb.unit } : null;
}
