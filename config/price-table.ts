/**
 * VINOM AI — the raw price table (no validation code, so marketing pages can show "from ✦ N"
 * without shipping the zod schemas). The quote logic lives in config/pricing.ts.
 */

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


/** Value of one credit in USD (used for margin reporting in admin). Based on Pro plan. */
export const CREDIT_USD = 29 / 1200;
