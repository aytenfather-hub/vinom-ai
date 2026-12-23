/**
 * VINOM AI — the raw price table (no validation code, so marketing pages can show "from ✦ N"
 * without shipping the zod schemas). The quote logic lives in config/pricing.ts.
 *
 * These are the DEFAULTS. In real mode the server reads the live numbers from `pricing_rules`
 * (admin-editable, no deploy) and the browser previews with the same live table (/api/catalog).
 *
 * Credits are set from the provider's real cost: credits = ceil(usd × 2.5 / $0.0166) — 2.5× the cost at
 * the cheapest credit we sell (Business plan), so every plan keeps ≥ 60% gross margin.
 * `providerUsdPerUnit` = the provider's list price we pay (Replicate / ElevenLabs API rate).
 */

export type PriceUnit = 'image' | 'second' | '100chars' | '10seconds' | 'clip' | 'minute';
/** Per-resolution prices for models whose real cost depends on the resolution (video). */
export type ResPrices = Record<string, { perUnit: number; providerUsdPerUnit: number }>;
export interface ModelPrice { perUnit: number; unit: PriceUnit; providerUsdPerUnit: number; res?: ResPrices; real?: boolean }
export interface ToolPrice { perUnit: number; unit: 'image' | 'second' | 'job'; providerUsdPerUnit: number }
export interface PriceTable { modelBase: Record<string, ModelPrice>; toolBase: Record<string, ToolPrice> }

// ---------------------------------------------------------------- per-model unit prices
/** Credits per unit. Image models: per image. Video: per second (by resolution). Audio: see unit. */
export const modelBase: Record<string, ModelPrice> = {
  // image (Replicate, per image)
  'flux-schnell': { perUnit: 1, unit: 'image', providerUsdPerUnit: 0.003, real: true },
  'flux-dev': { perUnit: 4, unit: 'image', providerUsdPerUnit: 0.025, real: true },
  'seedream-4': { perUnit: 5, unit: 'image', providerUsdPerUnit: 0.03, real: true },
  'nano-banana': { perUnit: 6, unit: 'image', providerUsdPerUnit: 0.039, real: true },
  'flux-kontext-pro': { perUnit: 7, unit: 'image', providerUsdPerUnit: 0.04, real: true },
  'flux-1-1-pro': { perUnit: 7, unit: 'image', providerUsdPerUnit: 0.04, real: true },
  // video (per second of output)
  'seedance-1-lite': {
    perUnit: 6, unit: 'second', providerUsdPerUnit: 0.036, real: true,
    res: { '480p': { perUnit: 3, providerUsdPerUnit: 0.018 }, '720p': { perUnit: 6, providerUsdPerUnit: 0.036 }, '1080p': { perUnit: 11, providerUsdPerUnit: 0.072 } },
  },
  'hailuo-02': {
    perUnit: 7, unit: 'second', providerUsdPerUnit: 0.045, real: true,
    res: { '720p': { perUnit: 7, providerUsdPerUnit: 0.045 }, '1080p': { perUnit: 13, providerUsdPerUnit: 0.08 } },
  },
  'kling-2-5-turbo': { perUnit: 11, unit: 'second', providerUsdPerUnit: 0.07, real: true, res: { '1080p': { perUnit: 11, providerUsdPerUnit: 0.07 } } },
  'seedance-1-pro': {
    perUnit: 5, unit: 'second', providerUsdPerUnit: 0.03, real: true,
    res: { '480p': { perUnit: 5, providerUsdPerUnit: 0.03 }, '1080p': { perUnit: 23, providerUsdPerUnit: 0.15 } },
  },
  'veo-3-fast': {
    perUnit: 23, unit: 'second', providerUsdPerUnit: 0.15, real: true,
    res: { '720p': { perUnit: 23, providerUsdPerUnit: 0.15 }, '1080p': { perUnit: 23, providerUsdPerUnit: 0.15 } },
  },
  'wan-animate': { perUnit: 32, unit: 'second', providerUsdPerUnit: 0.2, real: true }, // billed by Replicate run time; 0.2/s is a safe ceiling
  // ---- newest generation (Replicate list prices probed 2026-12-19 from the official model pages; where a promo
  // price was shown, the list price is used). Image models priced per image by resolution.
  'nano-banana-3': { perUnit: 6, unit: 'image', providerUsdPerUnit: 0.0336, real: true, res: { '1K': { perUnit: 6, providerUsdPerUnit: 0.0336 }, '2K': { perUnit: 8, providerUsdPerUnit: 0.0504 }, '4K': { perUnit: 18, providerUsdPerUnit: 0.1134 } } },
  'flux-3-1': { perUnit: 5, unit: 'image', providerUsdPerUnit: 0.03, real: true, res: { '1K': { perUnit: 5, providerUsdPerUnit: 0.03 }, '2K': { perUnit: 10, providerUsdPerUnit: 0.06 }, '4K': { perUnit: 43, providerUsdPerUnit: 0.28 } } },
  'kling-image-4': { perUnit: 10, unit: 'image', providerUsdPerUnit: 0.063, real: true, res: { '2K': { perUnit: 10, providerUsdPerUnit: 0.063 }, '4K': { perUnit: 15, providerUsdPerUnit: 0.094 } } },
  'ideogram-4-6': { perUnit: 10, unit: 'image', providerUsdPerUnit: 0.06, real: true, res: { '2K': { perUnit: 10, providerUsdPerUnit: 0.06 }, '4K': { perUnit: 31, providerUsdPerUnit: 0.2 } } },
  'gpt-image-2-6': { perUnit: 14, unit: 'image', providerUsdPerUnit: 0.09, real: true, res: { '1K': { perUnit: 14, providerUsdPerUnit: 0.09 } } },
  // video: `res` = with sound (or the only price); `<res>:silent` = the price when sound is off (Veo 3.1)
  'veo-3-1': { perUnit: 61, unit: 'second', providerUsdPerUnit: 0.4, real: true, res: { '720p': { perUnit: 61, providerUsdPerUnit: 0.4 }, '1080p': { perUnit: 61, providerUsdPerUnit: 0.4 }, '720p:silent': { perUnit: 31, providerUsdPerUnit: 0.2 }, '1080p:silent': { perUnit: 31, providerUsdPerUnit: 0.2 } } },
  'veo-3-1-fast': { perUnit: 23, unit: 'second', providerUsdPerUnit: 0.15, real: true, res: { '720p': { perUnit: 23, providerUsdPerUnit: 0.15 }, '1080p': { perUnit: 23, providerUsdPerUnit: 0.15 }, '720p:silent': { perUnit: 16, providerUsdPerUnit: 0.1 }, '1080p:silent': { perUnit: 16, providerUsdPerUnit: 0.1 } } },
  'veo-3-1-lite': { perUnit: 10, unit: 'second', providerUsdPerUnit: 0.06, real: true, res: { '720p': { perUnit: 10, providerUsdPerUnit: 0.06 }, '1080p': { perUnit: 16, providerUsdPerUnit: 0.1 } } },
  'kling-4-5': { perUnit: 10, unit: 'second', providerUsdPerUnit: 0.066, real: true, res: { '480p': { perUnit: 10, providerUsdPerUnit: 0.066 }, '1080p': { perUnit: 38, providerUsdPerUnit: 0.246 } } },
  'omni-1-2': { perUnit: 16, unit: 'second', providerUsdPerUnit: 0.105, real: true, res: { '720p': { perUnit: 16, providerUsdPerUnit: 0.105 }, '1080p': { perUnit: 24, providerUsdPerUnit: 0.155 }, '4K': { perUnit: 47, providerUsdPerUnit: 0.31 } } },
  'minimax-h3': { perUnit: 13, unit: 'second', providerUsdPerUnit: 0.08, real: true, res: { '768p': { perUnit: 13, providerUsdPerUnit: 0.08 }, '2K': { perUnit: 20, providerUsdPerUnit: 0.13 } } },
  'minimax-h3-lite': { perUnit: 4, unit: 'second', providerUsdPerUnit: 0.025, real: true, res: { '480p': { perUnit: 4, providerUsdPerUnit: 0.025 }, '768p': { perUnit: 7, providerUsdPerUnit: 0.04 } } },
  'happywan': { perUnit: 8, unit: 'second', providerUsdPerUnit: 0.05, real: true, res: { '480p': { perUnit: 8, providerUsdPerUnit: 0.05 }, '720p': { perUnit: 16, providerUsdPerUnit: 0.1 }, '1080p': { perUnit: 31, providerUsdPerUnit: 0.2 } } },
  'wan-3': { perUnit: 8, unit: 'second', providerUsdPerUnit: 0.05, real: true, res: { '480p': { perUnit: 8, providerUsdPerUnit: 0.05 }, '720p': { perUnit: 16, providerUsdPerUnit: 0.1 }, '1080p': { perUnit: 31, providerUsdPerUnit: 0.2 } } },
  // ---- fal only (OFF): research prices at fal's rate, to be re-checked on fal's page by the probe before any test.
  // Seedance 2.6 on fal ≈ 2× the BytePlus direct price; Muse Video 2 at its list price (the 50% promo ends Jan 1).
  'seedream-5-5': { perUnit: 5, unit: 'image', providerUsdPerUnit: 0.03, real: true, res: { '1K': { perUnit: 5, providerUsdPerUnit: 0.03 }, '2K': { perUnit: 8, providerUsdPerUnit: 0.0525 } } },
  'muse-image-2': { perUnit: 2, unit: 'image', providerUsdPerUnit: 0.01, real: true, res: { '1K': { perUnit: 2, providerUsdPerUnit: 0.01 } } },
  'seedance-2-6': { perUnit: 74, unit: 'second', providerUsdPerUnit: 0.488, real: true, res: { '720p': { perUnit: 74, providerUsdPerUnit: 0.488 }, '1080p': { perUnit: 182, providerUsdPerUnit: 1.206 }, '4K': { perUnit: 294, providerUsdPerUnit: 1.944 } } },
  'grok-imagine-1-5': { perUnit: 13, unit: 'second', providerUsdPerUnit: 0.08, real: true, res: { '480p': { perUnit: 13, providerUsdPerUnit: 0.08 }, '720p': { perUnit: 22, providerUsdPerUnit: 0.14 }, '1080p': { perUnit: 38, providerUsdPerUnit: 0.25 } } },
  'grok-imagine-1-5-lite': { perUnit: 4, unit: 'second', providerUsdPerUnit: 0.02, real: true, res: { '480p': { perUnit: 4, providerUsdPerUnit: 0.02 }, '720p': { perUnit: 5, providerUsdPerUnit: 0.03 } } },
  'muse-video-2': { perUnit: 13, unit: 'second', providerUsdPerUnit: 0.08, real: true, res: { '720p': { perUnit: 13, providerUsdPerUnit: 0.08 } } },
  'magi-2': { perUnit: 16, unit: 'second', providerUsdPerUnit: 0.1, real: true, res: { '1080p': { perUnit: 16, providerUsdPerUnit: 0.1 } } },
  // utility models behind Edit → Upscale / Remove background (Replicate community models, billed per GPU second;
  // typical run from the official page 2026-12-19: Real-ESRGAN ≈ $0.003, background remover ≈ $0.00042). The edit
  // tool rows below charge the user; these rows only give admin the real cost per run.
  'real-esrgan': { perUnit: 1, unit: 'image', providerUsdPerUnit: 0.003, real: true },
  'bg-remover': { perUnit: 1, unit: 'image', providerUsdPerUnit: 0.00042, real: true },
  'flux-fill-pro': { perUnit: 8, unit: 'image', providerUsdPerUnit: 0.05, real: true },
  'bria-expand': { perUnit: 7, unit: 'image', providerUsdPerUnit: 0.04, real: true },
  // fal Topaz video upscale, per second of video, by output resolution (fal list: $0.02/s to 1080p, $0.08/s above)
  'topaz-video-upscale': { perUnit: 4, unit: 'second', providerUsdPerUnit: 0.02, real: true, res: { '1080p': { perUnit: 4, providerUsdPerUnit: 0.02 }, '4K': { perUnit: 13, providerUsdPerUnit: 0.08 } } },
  // audio (ElevenLabs API rates; on the free plan the real bill is $0 but we book this cost)
  // ElevenLabs Starter: $5 / 30,000 credits = $0.0001667 per credit. Prices ≥ 2.5× cost at the lowest
  // price we sell a credit for (CREDIT_USD_FLOOR): Flash 0.5 credit/char → $0.00833 per 100 chars;
  // v3 1 credit/char → $0.01667; sound effects 40 credits/s → $0.00667/s; music ≈ 900 credits/min → $0.025 per 10 s.
  'eleven-flash-v2-5': { perUnit: 2, unit: '100chars', providerUsdPerUnit: 0.00833, real: true },
  'eleven-v3': { perUnit: 3, unit: '100chars', providerUsdPerUnit: 0.01667, real: true },
  'eleven-sfx': { perUnit: 2, unit: 'second', providerUsdPerUnit: 0.00667, real: true },
  'eleven-music': { perUnit: 4, unit: '10seconds', providerUsdPerUnit: 0.025, real: true },
  // Replicate: $0.15 per output file (one song), probed 2026-12-19
  'minimax-music-2-6': { perUnit: 23, unit: 'clip', providerUsdPerUnit: 0.15, real: true },
  // ElevenLabs Scribe speech-to-text: $0.22 / hour list price (≈ $0.0037 / min); 1 ✦ ($0.0166) per started minute ≈ 4.5×
  'eleven-scribe': { perUnit: 1, unit: 'minute', providerUsdPerUnit: 0.0037, real: true },
  // Kling Lip-Sync (official Replicate page, 2026-12-19): $0.014 per second of output video → 3 ✦/s ≈ 3.6×
  'kling-lip-sync': { perUnit: 3, unit: 'second', providerUsdPerUnit: 0.014, real: true },
};

/** Fixed-price utility tools (edit tools, apps, training). Value = credits per unit described. */
export const toolBase: Record<string, ToolPrice> = {
  'edit.upscale-image': { perUnit: 1, unit: 'image', providerUsdPerUnit: 0.003 },
  'edit.remove-bg': { perUnit: 1, unit: 'image', providerUsdPerUnit: 0.00042 },
  'edit.upscale-video': { perUnit: 4, unit: 'second', providerUsdPerUnit: 0.02 },
  'edit.inpaint': { perUnit: 8, unit: 'image', providerUsdPerUnit: 0.05 }, // FLUX Fill Pro $0.05/image → 2.65×
  'edit.outpaint': { perUnit: 7, unit: 'image', providerUsdPerUnit: 0.04 }, // Bria Expand $0.04/image → 2.9×
  'edit.relight': { perUnit: 6, unit: 'image', providerUsdPerUnit: 0.039 }, // Nano Banana edit, 2.55×
  'edit.stabilize': { perUnit: 2, unit: 'second', providerUsdPerUnit: 0.01 },
  'edit.color': { perUnit: 2, unit: 'second', providerUsdPerUnit: 0.01 },
  'edit.reframe': { perUnit: 2, unit: 'second', providerUsdPerUnit: 0.012 },
  'edit.compress': { perUnit: 1, unit: 'job', providerUsdPerUnit: 0.002 },
  'characters.train': { perUnit: 40, unit: 'job', providerUsdPerUnit: 1.2 },
  'apps.run': { perUnit: 6, unit: 'job', providerUsdPerUnit: 0.04 },
  'audio.dub': { perUnit: 2, unit: 'second', providerUsdPerUnit: 0.012 },
};

export const defaultPriceTable: PriceTable = { modelBase, toolBase };

/** The clip length the "from" price of a video edit tool is shown for (the edit studio's default length too). */
export const EDIT_FROM_SECONDS = 5;
const EDIT_IMAGE_TOOLS = ['upscale-image', 'remove-bg', 'inpaint', 'outpaint', 'relight'];

/**
 * "From" price of an edit tool: one image at the default settings (2× for upscale), or a 5-second clip at 1080p.
 * The same numbers quote() charges (tests/unit/edit-from-price.test.ts holds them equal); kept here, without the
 * zod schemas, so tool cards can show it. Shown on /tools, the home tool cards and /pricing.md.
 */
export function editToolFrom(slug: string, table: PriceTable = defaultPriceTable): number | null {
  if (slug === 'upscale-video') {
    const m = table.modelBase['topaz-video-upscale'];
    const per = m?.res?.['1080p']?.perUnit ?? m?.perUnit;
    return per == null ? null : Number(per) * EDIT_FROM_SECONDS;
  }
  const tb = table.toolBase[`edit.${slug}`];
  if (!tb) return null;
  if (EDIT_IMAGE_TOOLS.includes(slug)) return Number(tb.perUnit);
  return tb.unit === 'second' ? Number(tb.perUnit) * EDIT_FROM_SECONDS : Number(tb.perUnit);
}

// ---------------------------------------------------------------- multipliers
export const multipliers = {
  imageResolution: { '1K': 1, '2K': 1.5, '4K': 3 } as Record<string, number>,
  videoResolution: { '480p': 0.6, '720p': 1, '1080p': 1.6, '4K': 3 } as Record<string, number>,
  sound: 1.25,
  multiShot: 1.2,
  highBitrate: 1.1,
  /** "Boost speed" — free on plans with boostSpeed, ×1.5 otherwise (demo models only: real providers have no priority lane) */
  boost: 1.5,
  /** video edit operations relative to create */
  videoEditOp: { extend: 1, replace: 1.2, background: 1.1, lipsync: 0.8, voice: 0.5, fps: 0.4, resolution: 0.6 } as Record<string, number>,
  /** marketing ad formats */
  adType: { 'tv-spot': 1.3, ugc: 1, unboxing: 1.1, 'hyper-motion': 1.4, commercial: 1.25 } as Record<string, number>,
  /** Credits for one voice-clone setup */
  voiceCloneSetup: 20,
};

/** Credit price floor used to set credits from real cost (Business plan: $199 / 12,000 credits). */
export const CREDIT_USD_FLOOR = 199 / 12000;
/** Target: credits are worth ≥ this many times the provider cost at the floor price. */
export const PRICE_MARKUP = 2.5;
/**
 * Value of one credit in USD for margin reporting in admin. The conservative floor (Business plan, the cheapest
 * credit we sell), the same base prices are set from — so the admin margin is the worst case, never flattered
 * by the Pro price ($0.0242).
 */
export const CREDIT_USD = CREDIT_USD_FLOOR;
