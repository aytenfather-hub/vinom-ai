/**
 * VINOM AI — central pricing table (single source of truth for credit cost).
 *
 *   cost = ceil( basePerUnit(model, tool) × units × Π multipliers )
 *
 * SECURITY: this module is imported by the browser ONLY to *preview* cost on the Generate button.
 * The server (lib/server/credits.ts) recomputes the cost from the same table and never trusts
 * any amount sent by the client — requests that include cost/credits/amount fields are rejected.
 * Real mode: the live numbers come from the `pricing_rules` table (editable from /admin/models) and are
 * passed in as `table`; the defaults in config/price-table.ts are only the seed.
 */
import { z } from 'zod';
import type { PlanId } from '@/lib/types';
import { modelBase, multipliers, defaultPriceTable, type PriceTable } from './price-table';
import { modelOpenFor } from './plan-models';

export { modelBase, toolBase, multipliers, CREDIT_USD, defaultPriceTable } from './price-table';
export type { PriceTable, ModelPrice, ToolPrice, ResPrices } from './price-table';

// ---------------------------------------------------------------- tool ids & param schemas
const ratio = z.string().max(8).default('1:1');
const common = { boost: z.boolean().default(false) };

export const toolSchemas = {
  'image.create': z.object({
    model: z.string(),
    resolution: z.enum(['1K', '2K', '4K']).default('1K'),
    aspectRatio: ratio,
    numImages: z.number().int().min(1).max(4).default(1),
    ...common,
  }),
  'video.create': z.object({
    model: z.string(),
    duration: z.number().int().min(3).max(15).default(5),
    resolution: z.enum(['480p', '720p', '768p', '1080p', '2K', '4K']).default('720p'),
    aspectRatio: z.string().max(8).default('16:9'),
    sound: z.boolean().default(false),
    multiShot: z.boolean().default(false),
    bitrate: z.enum(['standard', 'high']).default('standard'),
    ...common,
  }),
  'video.edit': z.object({
    model: z.string(),
    operation: z.enum(['extend', 'replace', 'background', 'lipsync', 'voice', 'fps', 'resolution']),
    duration: z.number().int().min(1).max(10).default(5),
    resolution: z.enum(['480p', '720p', '1080p', '4K']).default('720p'),
    ...common,
  }),
  'video.motion': z.object({
    model: z.string().default('wan-animate'),
    duration: z.number().int().min(3).max(10).default(5),
    resolution: z.enum(['720p', '1080p']).default('720p'),
    ...common,
  }),
  'audio.tts': z.object({ model: z.string().default('eleven-flash-v2-5'), chars: z.number().int().min(1).max(5000), ...common }),
  'audio.clone': z.object({ model: z.string().default('eleven-flash-v2-5'), chars: z.number().int().min(1).max(5000), ...common }),
  'audio.music': z.object({ model: z.string().default('eleven-music'), duration: z.number().int().min(5).max(180), ...common }),
  'audio.song': z.object({ model: z.string().default('minimax-music-2-6'), lyrics: z.string().max(3500).default(''), instrumental: z.boolean().default(false), ...common }),
  'audio.sfx': z.object({ model: z.string().default('eleven-sfx'), variations: z.number().int().min(1).max(4).default(1), duration: z.number().int().min(1).max(10).default(5), ...common }),
  'audio.dub': z.object({ duration: z.number().int().min(1).max(300), ...common }),
  // lip-sync: one video of the user's + one voice file; `duration` is measured by the server from the video
  'video.lipsync': z.object({ model: z.string().default('kling-lip-sync'), duration: z.number().int().min(1).max(10), ...common }),
  'edit.subtitles': z.object({ model: z.string().default('eleven-scribe'), duration: z.number().int().min(1).max(600), language: z.enum(['ar', 'en', 'auto']).default('ar'), ...common }),
  'edit.image': z.object({
    tool: z.enum(['upscale-image', 'remove-bg', 'inpaint', 'outpaint', 'relight']),
    scale: z.number().int().min(1).max(4).default(2),
    /** upscale only: GFPGAN face restore (same run, same price) */
    faceEnhance: z.boolean().default(false),
    /** relight only: light position on the image (0–1), colour temperature (K) and strength (0–100) */
    lightX: z.number().min(0).max(1).default(0.5),
    lightY: z.number().min(0).max(1).default(0.5),
    temperature: z.number().int().min(2700).max(9000).default(5600),
    intensity: z.number().min(0).max(100).default(60),
    ...common,
  }),
  'edit.video': z.object({
    tool: z.enum(['upscale-video', 'stabilize', 'color', 'reframe', 'compress']),
    duration: z.number().int().min(1).max(120).default(10),
    targetResolution: z.enum(['720p', '1080p', '4K']).default('1080p'),
    /** upscale-video only: Topaz noise reduction (same run, same price) */
    denoise: z.boolean().default(false),
    ...common,
  }),
  'mstudio.ad': z.object({
    model: z.string().default('seedance-1-lite'),
    adType: z.enum(['tv-spot', 'ugc', 'unboxing', 'hyper-motion', 'commercial']),
    duration: z.number().int().min(5).max(30).default(10),
    resolution: z.enum(['720p', '1080p', '4K']).default('720p'),
    aspectRatio: z.string().max(8).default('9:16'),
    ...common,
  }),
  'film.shot': z.object({
    model: z.string().default('seedance-1-lite'),
    duration: z.number().int().min(3).max(15).default(5),
    resolution: z.enum(['720p', '1080p', '4K']).default('720p'),
    ...common,
  }),
  'characters.train': z.object({ images: z.number().int().min(5).max(20) }),
  'apps.run': z.object({ app: z.string(), outputs: z.number().int().min(1).max(4).default(1), ...common }),
} as const;

export type ToolId = keyof typeof toolSchemas;
export type ToolParams<T extends ToolId> = z.input<(typeof toolSchemas)[T]>;

export interface CostLine {
  key: string; // i18n key under credits.breakdown.*
  value: string; // e.g. "×1.6", "5s", "✦ 6/s"
}
export interface Quote {
  tool: ToolId;
  total: number;
  /** what the provider costs us in USD (admin margin) */
  providerUsd: number;
  lines: CostLine[];
}

export class PricingError extends Error {
  constructor(public code: 'unknown_tool' | 'unknown_model' | 'invalid_params' | 'resolution_locked' | 'model_locked', message: string) {
    super(message);
  }
}

const RES_RANK: Record<string, number> = { '480p': 0, '720p': 1, '768p': 1, '1080p': 2, '4K': 3, '1K': 1, '2K': 2 };

interface QuoteCtx {
  /** Plan of the requesting user — controls boost pricing and resolution caps */
  planId: PlanId;
  planMaxResolution: '720p' | '1080p' | '4K';
  planBoostIncluded: boolean;
}

const round = (n: number) => Math.max(1, Math.ceil(n - 1e-9));

/**
 * Compute a quote. Pure function — identical on client and server.
 * Throws PricingError for unknown tool/model or invalid params.
 */
export function quote(tool: string, rawParams: unknown, ctx: QuoteCtx, table: PriceTable = defaultPriceTable): Quote {
  if (!(tool in toolSchemas)) throw new PricingError('unknown_tool', `Unknown tool ${tool}`);
  const schema = toolSchemas[tool as ToolId];
  const parsed = schema.safeParse(rawParams);
  if (!parsed.success) throw new PricingError('invalid_params', parsed.error.issues.map((i) => i.path.join('.') + ': ' + i.message).join('; '));
  const p = parsed.data as Record<string, any>;
  const lines: CostLine[] = [];
  let units = 1;
  let base = 0;
  let usd = 0;
  let mult = 1;
  /** real provider models are priced from the provider's table only (no synthetic multipliers, no boost lane) */
  let real = false;
  let modelUnit = '';

  /** `sound === false` picks the `<res>:silent` price when the model has one (Veo 3.1 bills sound separately). */
  const useModel = (slug: string, resolution?: string, sound?: boolean) => {
    const m = table.modelBase[slug];
    if (!m) throw new PricingError('unknown_model', `Unknown model ${slug}`);
    // the Free plan cannot run the costliest models (config/plan-models.ts): enforced here, where every charge is priced
    if (!modelOpenFor(ctx.planId, slug)) throw new PricingError('model_locked', `${slug} is available from the Basic plan`);
    real = Boolean(m.real);
    modelUnit = m.unit;
    const r = m.res && resolution ? (sound === false ? m.res[`${resolution}:silent`] : undefined) ?? m.res[resolution] : undefined;
    if (m.res && resolution && !r) throw new PricingError('invalid_params', `resolution: ${resolution} is not available for this model`);
    base = r?.perUnit ?? m.perUnit;
    usd = r?.providerUsdPerUnit ?? m.providerUsdPerUnit;
    lines.push({ key: 'base', value: `✦ ${base}/${m.unit}` });
  };
  const useTool = (key: string) => {
    const tb = table.toolBase[key];
    if (!tb) throw new PricingError('unknown_tool', `No price for ${key}`);
    base = tb.perUnit;
    usd = tb.providerUsdPerUnit;
    lines.push({ key: 'base', value: `✦ ${tb.perUnit}/${tb.unit}` });
  };
  const capVideoRes = (res: string) => {
    const cap = ctx.planMaxResolution;
    if ((RES_RANK[res] ?? 0) > (RES_RANK[cap] ?? 0)) throw new PricingError('resolution_locked', `${res} requires a higher plan`);
  };
  const videoRes = (res: string) => {
    capVideoRes(res);
    if (real) { lines.push({ key: 'resolution', value: res }); return; } // already in the per-resolution price
    const m = multipliers.videoResolution[res] ?? 1;
    if (m !== 1) lines.push({ key: 'resolution', value: `${res} ×${m}` });
    mult *= m;
  };

  switch (tool as ToolId) {
    case 'image.create': {
      // newest image models bill per resolution (their own `res` table); older ones use the multiplier below
      const im = table.modelBase[p.model];
      useModel(p.model, im?.res ? p.resolution : undefined);
      units = p.numImages;
      lines.push({ key: 'images', value: `×${units}` });
      if (p.resolution === '4K' && ctx.planMaxResolution !== '4K') throw new PricingError('resolution_locked', '4K requires Ultimate');
      const m = real ? 1 : multipliers.imageResolution[p.resolution];
      if (real && im?.res) lines.push({ key: 'resolution', value: p.resolution });
      if (m !== 1) lines.push({ key: 'resolution', value: `${p.resolution} ×${m}` });
      mult *= m;
      break;
    }
    case 'video.create': {
      useModel(p.model, p.resolution, p.sound);
      units = p.duration;
      lines.push({ key: 'duration', value: `${units}s` });
      videoRes(p.resolution);
      if (real) break; // sound / multi-shot / bitrate are part of the model's own price
      if (p.sound) { mult *= multipliers.sound; lines.push({ key: 'sound', value: `×${multipliers.sound}` }); }
      if (p.multiShot) { mult *= multipliers.multiShot; lines.push({ key: 'multiShot', value: `×${multipliers.multiShot}` }); }
      if (p.bitrate === 'high') { mult *= multipliers.highBitrate; lines.push({ key: 'bitrate', value: `×${multipliers.highBitrate}` }); }
      break;
    }
    case 'video.edit': {
      useModel(p.model, p.resolution);
      units = p.duration;
      lines.push({ key: 'duration', value: `${units}s` });
      const op = multipliers.videoEditOp[p.operation] ?? 1;
      mult *= op;
      lines.push({ key: 'operation', value: `×${op}` });
      videoRes(p.resolution);
      break;
    }
    case 'video.motion': {
      useModel(p.model, p.resolution);
      units = p.duration;
      lines.push({ key: 'duration', value: `${units}s` });
      videoRes(p.resolution);
      break;
    }
    case 'audio.tts':
    case 'audio.clone': {
      useModel(p.model);
      units = Math.ceil(p.chars / 100);
      lines.push({ key: 'characters', value: `${p.chars}` });
      break;
    }
    case 'audio.music': {
      useModel(p.model);
      units = Math.ceil(p.duration / 10);
      lines.push({ key: 'duration', value: `${p.duration}s` });
      break;
    }
    case 'audio.song': {
      useModel(p.model);
      units = 1; // one song per run
      lines.push({ key: 'songs', value: '×1' });
      break;
    }
    case 'audio.sfx': {
      useModel(p.model);
      // ElevenLabs bills sound effects per second of audio: price per second × duration × variations
      units = modelUnit === 'second' ? p.variations * p.duration : p.variations;
      if (modelUnit === 'second') lines.push({ key: 'duration', value: `${p.duration}s` });
      lines.push({ key: 'variations', value: `×${p.variations}` });
      break;
    }
    case 'audio.dub': {
      useTool('audio.dub');
      units = p.duration;
      lines.push({ key: 'duration', value: `${units}s` });
      break;
    }
    case 'video.lipsync': {
      useModel(p.model);
      units = p.duration; // the provider bills each second of the output video (as long as the input video)
      lines.push({ key: 'duration', value: `${units}s` });
      break;
    }
    case 'edit.subtitles': {
      useModel(p.model);
      units = Math.ceil(p.duration / 60); // per started minute of the video
      lines.push({ key: 'duration', value: `${p.duration}s` });
      break;
    }
    case 'edit.image': {
      useTool(`edit.${p.tool}`);
      if (p.tool === 'upscale-image' && p.scale === 4) { mult *= 2; lines.push({ key: 'scale', value: '4× ×2' }); }
      break;
    }
    case 'edit.video': {
      if (p.tool === 'upscale-video') {
        // priced as the real upscaler, per second of the video, by the resolution it is raised to
        useModel('topaz-video-upscale', p.targetResolution);
        units = p.duration;
        lines.push({ key: 'duration', value: `${units}s` });
        videoRes(p.targetResolution);
        break;
      }
      useTool(`edit.${p.tool}`);
      const tb = table.toolBase[`edit.${p.tool}`];
      units = tb.unit === 'second' ? p.duration : 1;
      if (tb.unit === 'second') lines.push({ key: 'duration', value: `${units}s` });
      if (p.tool === 'upscale-video') videoRes(p.targetResolution);
      break;
    }
    case 'mstudio.ad': {
      useModel(p.model, p.resolution);
      units = p.duration;
      lines.push({ key: 'duration', value: `${units}s` });
      const at = multipliers.adType[p.adType] ?? 1;
      mult *= at;
      lines.push({ key: 'adType', value: `×${at}` });
      videoRes(p.resolution);
      break;
    }
    case 'film.shot': {
      useModel(p.model, p.resolution);
      units = p.duration;
      lines.push({ key: 'duration', value: `${units}s` });
      videoRes(p.resolution);
      break;
    }
    case 'characters.train': {
      useTool('characters.train');
      break;
    }
    case 'apps.run': {
      useTool('apps.run');
      units = p.outputs;
      lines.push({ key: 'outputs', value: `×${units}` });
      break;
    }
  }

  if (p.boost && !ctx.planBoostIncluded && !real) {
    mult *= multipliers.boost;
    lines.push({ key: 'boost', value: `×${multipliers.boost}` });
  }

  let total = round(base * units * mult);
  if (tool === 'audio.clone') {
    total += multipliers.voiceCloneSetup;
    lines.push({ key: 'cloneSetup', value: `+✦ ${multipliers.voiceCloneSetup}` });
  }
  return { tool: tool as ToolId, total, providerUsd: +(usd * units * mult).toFixed(4), lines };
}


/** Keys that must NEVER appear in a generation request body (client may not dictate price). */
export const FORBIDDEN_CLIENT_PRICE_KEYS = ['cost', 'credits', 'amount', 'price', 'total', 'charge'];

// ---------------------------------------------------------------- admin price overrides (shared by server + preview)
export interface PriceOverride { perUnit?: number; providerUsdPerUnit?: number; enabled?: boolean }

/**
 * Rescale a quote when an admin changed a model's per-unit price (/admin/models). Fixed add-ons (voice-clone setup)
 * are kept. Pure: the server uses it for the authoritative charge and the browser for the identical preview.
 */
export function applyPriceOverride(q: Quote, model: string | undefined, ov: PriceOverride | undefined): Quote {
  const base = model ? modelBase[model] : undefined;
  if (!base || !ov) return q;
  const priceChanged = !!ov.perUnit && ov.perUnit !== base.perUnit;
  const usdChanged = ov.providerUsdPerUnit !== undefined && ov.providerUsdPerUnit !== base.providerUsdPerUnit;
  if (!priceChanged && !usdChanged) return q;
  const fixed = q.tool === 'audio.clone' ? multipliers.voiceCloneSetup : 0;
  const perUnit = ov.perUnit ?? base.perUnit;
  const total = Math.max(1, Math.ceil(((q.total - fixed) * perUnit) / base.perUnit - 1e-9)) + fixed;
  const usd = ov.providerUsdPerUnit ?? base.providerUsdPerUnit;
  const providerUsd = base.providerUsdPerUnit ? +((q.providerUsd * usd) / base.providerUsdPerUnit).toFixed(4) : q.providerUsd;
  return { ...q, total, providerUsd, lines: q.lines.map((l) => (l.key === 'base' ? { ...l, value: `✦ ${perUnit}/${base.unit}` } : l)) };
}
