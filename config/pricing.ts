/**
 * VINOM AI — central pricing table (single source of truth for credit cost).
 *
 *   cost = ceil( basePerUnit(model, tool) × units × Π multipliers )
 *
 * SECURITY: this module is imported by the browser ONLY to *preview* cost on the Generate button.
 * The server (lib/server/credits.ts) recomputes the cost from the same table and never trusts
 * any amount sent by the client — requests that include cost/credits/amount fields are rejected.
 * Phase 2: the numbers below move to the `pricing_rules` table, editable from /admin/models.
 */
import { z } from 'zod';
import type { PlanId } from '@/lib/types';

// ---------------------------------------------------------------- per-model unit prices
/** Credits per unit. Image models: per image at 1K. Video: per second at 720p. Audio: see unit. */
export const modelBase: Record<string, { perUnit: number; unit: 'image' | 'second' | '100chars' | '10seconds' | 'clip'; providerUsdPerUnit: number }> = {
  'ember-image-2': { perUnit: 2, unit: 'image', providerUsdPerUnit: 0.012 },
  'lumen-xl': { perUnit: 4, unit: 'image', providerUsdPerUnit: 0.03 },
  inkline: { perUnit: 3, unit: 'image', providerUsdPerUnit: 0.02 },
  'ember-edit': { perUnit: 4, unit: 'image', providerUsdPerUnit: 0.028 },
  'ember-motion-2': { perUnit: 6, unit: 'second', providerUsdPerUnit: 0.045 },
  'drift-cinema': { perUnit: 9, unit: 'second', providerUsdPerUnit: 0.07 },
  'pulse-fast': { perUnit: 3, unit: 'second', providerUsdPerUnit: 0.02 },
  'atlas-4k': { perUnit: 14, unit: 'second', providerUsdPerUnit: 0.11 },
  mimic: { perUnit: 8, unit: 'second', providerUsdPerUnit: 0.06 },
  voxa: { perUnit: 1, unit: '100chars', providerUsdPerUnit: 0.004 },
  score: { perUnit: 2, unit: '10seconds', providerUsdPerUnit: 0.012 },
  foley: { perUnit: 1, unit: 'clip', providerUsdPerUnit: 0.005 },
};

/** Fixed-price utility tools (edit tools, apps, training). Value = credits per unit described. */
export const toolBase: Record<string, { perUnit: number; unit: 'image' | 'second' | 'job'; providerUsdPerUnit: number }> = {
  'edit.upscale-image': { perUnit: 4, unit: 'image', providerUsdPerUnit: 0.02 },
  'edit.upscale-video': { perUnit: 3, unit: 'second', providerUsdPerUnit: 0.02 },
  'edit.remove-bg': { perUnit: 1, unit: 'image', providerUsdPerUnit: 0.004 },
  'edit.inpaint': { perUnit: 3, unit: 'image', providerUsdPerUnit: 0.018 },
  'edit.outpaint': { perUnit: 4, unit: 'image', providerUsdPerUnit: 0.024 },
  'edit.relight': { perUnit: 4, unit: 'image', providerUsdPerUnit: 0.024 },
  'edit.stabilize': { perUnit: 2, unit: 'second', providerUsdPerUnit: 0.01 },
  'edit.color': { perUnit: 2, unit: 'second', providerUsdPerUnit: 0.01 },
  'edit.reframe': { perUnit: 2, unit: 'second', providerUsdPerUnit: 0.012 },
  'edit.compress': { perUnit: 1, unit: 'job', providerUsdPerUnit: 0.002 },
  'characters.train': { perUnit: 40, unit: 'job', providerUsdPerUnit: 1.2 },
  'apps.run': { perUnit: 6, unit: 'job', providerUsdPerUnit: 0.04 },
  'audio.dub': { perUnit: 2, unit: 'second', providerUsdPerUnit: 0.012 },
};

// ---------------------------------------------------------------- multipliers
export const multipliers = {
  imageResolution: { '1K': 1, '2K': 1.5, '4K': 3 } as Record<string, number>,
  videoResolution: { '480p': 0.6, '720p': 1, '1080p': 1.6, '4K': 3 } as Record<string, number>,
  sound: 1.25,
  multiShot: 1.2,
  highBitrate: 1.1,
  /** "Boost speed" — free on plans with boostSpeed, ×1.5 otherwise */
  boost: 1.5,
  /** video edit operations relative to create */
  videoEditOp: { extend: 1, replace: 1.2, background: 1.1, lipsync: 0.8, voice: 0.5, fps: 0.4, resolution: 0.6 } as Record<string, number>,
  /** marketing ad formats */
  adType: { 'tv-spot': 1.3, ugc: 1, unboxing: 1.1, 'hyper-motion': 1.4, commercial: 1.25 } as Record<string, number>,
  /** Credits for one voice-clone setup */
  voiceCloneSetup: 20,
};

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
    resolution: z.enum(['480p', '720p', '1080p', '4K']).default('720p'),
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
    model: z.string().default('mimic'),
    duration: z.number().int().min(3).max(10).default(5),
    resolution: z.enum(['720p', '1080p']).default('720p'),
    ...common,
  }),
  'audio.tts': z.object({ model: z.string().default('voxa'), chars: z.number().int().min(1).max(5000), ...common }),
  'audio.clone': z.object({ model: z.string().default('voxa'), chars: z.number().int().min(1).max(5000), ...common }),
  'audio.music': z.object({ model: z.string().default('score'), duration: z.number().int().min(5).max(180), ...common }),
  'audio.sfx': z.object({ model: z.string().default('foley'), variations: z.number().int().min(1).max(4).default(1), duration: z.number().int().min(1).max(10).default(5), ...common }),
  'audio.dub': z.object({ duration: z.number().int().min(1).max(300), ...common }),
  'edit.image': z.object({
    tool: z.enum(['upscale-image', 'remove-bg', 'inpaint', 'outpaint', 'relight']),
    scale: z.number().int().min(1).max(4).default(2),
    ...common,
  }),
  'edit.video': z.object({
    tool: z.enum(['upscale-video', 'stabilize', 'color', 'reframe', 'compress']),
    duration: z.number().int().min(1).max(120).default(10),
    targetResolution: z.enum(['720p', '1080p', '4K']).default('1080p'),
    ...common,
  }),
  'mstudio.ad': z.object({
    model: z.string().default('ember-motion-2'),
    adType: z.enum(['tv-spot', 'ugc', 'unboxing', 'hyper-motion', 'commercial']),
    duration: z.number().int().min(5).max(30).default(10),
    resolution: z.enum(['720p', '1080p', '4K']).default('720p'),
    aspectRatio: z.string().max(8).default('9:16'),
    ...common,
  }),
  'film.shot': z.object({
    model: z.string().default('drift-cinema'),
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
  constructor(public code: 'unknown_tool' | 'unknown_model' | 'invalid_params' | 'resolution_locked', message: string) {
    super(message);
  }
}

const RES_RANK: Record<string, number> = { '480p': 0, '720p': 1, '1080p': 2, '4K': 3, '1K': 1, '2K': 2 };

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
export function quote(tool: string, rawParams: unknown, ctx: QuoteCtx): Quote {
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

  const useModel = (slug: string) => {
    const m = modelBase[slug];
    if (!m) throw new PricingError('unknown_model', `Unknown model ${slug}`);
    base = m.perUnit;
    usd = m.providerUsdPerUnit;
    lines.push({ key: 'base', value: `✦ ${m.perUnit}/${m.unit}` });
  };
  const useTool = (key: string) => {
    const tb = toolBase[key];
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
    const m = multipliers.videoResolution[res] ?? 1;
    if (m !== 1) lines.push({ key: 'resolution', value: `${res} ×${m}` });
    mult *= m;
  };

  switch (tool as ToolId) {
    case 'image.create': {
      useModel(p.model);
      units = p.numImages;
      lines.push({ key: 'images', value: `×${units}` });
      if (p.resolution === '4K' && ctx.planMaxResolution !== '4K') throw new PricingError('resolution_locked', '4K requires Ultimate');
      const m = multipliers.imageResolution[p.resolution];
      if (m !== 1) lines.push({ key: 'resolution', value: `${p.resolution} ×${m}` });
      mult *= m;
      break;
    }
    case 'video.create': {
      useModel(p.model);
      units = p.duration;
      lines.push({ key: 'duration', value: `${units}s` });
      videoRes(p.resolution);
      if (p.sound) { mult *= multipliers.sound; lines.push({ key: 'sound', value: `×${multipliers.sound}` }); }
      if (p.multiShot) { mult *= multipliers.multiShot; lines.push({ key: 'multiShot', value: `×${multipliers.multiShot}` }); }
      if (p.bitrate === 'high') { mult *= multipliers.highBitrate; lines.push({ key: 'bitrate', value: `×${multipliers.highBitrate}` }); }
      break;
    }
    case 'video.edit': {
      useModel(p.model);
      units = p.duration;
      lines.push({ key: 'duration', value: `${units}s` });
      const op = multipliers.videoEditOp[p.operation] ?? 1;
      mult *= op;
      lines.push({ key: 'operation', value: `×${op}` });
      videoRes(p.resolution);
      break;
    }
    case 'video.motion': {
      useModel(p.model);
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
    case 'audio.sfx': {
      useModel(p.model);
      units = p.variations;
      lines.push({ key: 'variations', value: `×${units}` });
      break;
    }
    case 'audio.dub': {
      useTool('audio.dub');
      units = p.duration;
      lines.push({ key: 'duration', value: `${units}s` });
      break;
    }
    case 'edit.image': {
      useTool(`edit.${p.tool}`);
      if (p.tool === 'upscale-image' && p.scale === 4) { mult *= 2; lines.push({ key: 'scale', value: '4× ×2' }); }
      break;
    }
    case 'edit.video': {
      useTool(`edit.${p.tool}`);
      const tb = toolBase[`edit.${p.tool}`];
      units = tb.unit === 'second' ? p.duration : 1;
      if (tb.unit === 'second') lines.push({ key: 'duration', value: `${units}s` });
      if (p.tool === 'upscale-video') videoRes(p.targetResolution);
      break;
    }
    case 'mstudio.ad': {
      useModel(p.model);
      units = p.duration;
      lines.push({ key: 'duration', value: `${units}s` });
      const at = multipliers.adType[p.adType] ?? 1;
      mult *= at;
      lines.push({ key: 'adType', value: `×${at}` });
      videoRes(p.resolution);
      break;
    }
    case 'film.shot': {
      useModel(p.model);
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

  if (p.boost && !ctx.planBoostIncluded) {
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

/** Value of one credit in USD (used for margin reporting in admin). Based on Pro plan. */
export const CREDIT_USD = 29 / 1200;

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
