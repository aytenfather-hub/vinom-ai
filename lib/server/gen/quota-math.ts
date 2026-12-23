/**
 * Pure helpers for the ElevenLabs credit quota (no I/O, unit-tested). See ./quota.ts.
 */
export interface ElevenQuota {
  used: number | null; // credits used this cycle
  limit: number | null; // credits in the plan (Starter: 30,000)
  remaining: number | null;
  pct: number | null; // used / limit × 100
  resetAt: string | null; // when the plan's credits renew
  tier: string | null;
  status: string | null;
  exhausted: boolean;
  exhaustedUntil?: string; // set when a job hit the limit mid-way (numbers unknown)
  checkedAt: string | null;
  error?: string; // 'missing_permission' | 'http_500' | 'network'
  voiceSlots?: number | null; // custom voices the plan allows (voice_limit)
  voiceSlotsUsed?: number | null; // voice_slots_used
  canCloneInstant?: boolean | null; // can_use_instant_voice_cloning
  canCloneProfessional?: boolean | null; // can_use_professional_voice_cloning
  errorDetail?: string;
}

/** Below this many credits audio pauses for everyone (no job can be finished with less). */
export const PAUSE_BELOW = 20;

/** Alert the admin under this many credits left (app_settings elevenlabs.alert_remaining, default 8,000). */
export const LOW_CREDITS_DEFAULT = 8000;
export function lowCreditsFloor(setting: unknown): number {
  const n = Number(setting);
  return setting !== null && setting !== undefined && Number.isFinite(n) && n >= 0 ? n : LOW_CREDITS_DEFAULT;
}

export function parseElevenSubscription(body: unknown, now: Date): ElevenQuota {
  const b = (body ?? {}) as Record<string, unknown>;
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const used = num(b.character_count);
  const limit = num(b.character_limit);
  const resetUnix = num(b.next_character_count_reset_unix);
  const remaining = used !== null && limit !== null ? Math.max(0, limit - used) : null;
  const pct = used !== null && limit ? Math.min(100, +((used / limit) * 100).toFixed(1)) : null;
  return {
    used,
    limit,
    remaining,
    pct,
    resetAt: resetUnix ? new Date(resetUnix * 1000).toISOString() : null,
    tier: typeof b.tier === 'string' ? b.tier : null,
    status: typeof b.status === 'string' ? b.status : null,
    exhausted: remaining !== null && remaining < PAUSE_BELOW,
    checkedAt: now.toISOString(),
    voiceSlots: num(b.voice_limit),
    voiceSlotsUsed: num(b.voice_slots_used),
    canCloneInstant: typeof b.can_use_instant_voice_cloning === 'boolean' ? b.can_use_instant_voice_cloning : null,
    canCloneProfessional: typeof b.can_use_professional_voice_cloning === 'boolean' ? b.can_use_professional_voice_cloning : null,
  };
}

/**
 * Upper estimate of the ElevenLabs credits one job uses, to refuse it up front (before any ✦ are held) when the
 * plan cannot cover it. Speech: Flash 0.5 / v3 1 credit per character; sound effects 40 per second; music ≈ 15 per second (≈ 900 a minute).
 */
export function estimateElevenCredits(tool: string, model: string, params: Record<string, unknown>, prompt: string): number {
  const n = (v: unknown, d: number) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : d);
  if (tool === 'audio.tts' || tool === 'audio.clone') return Math.ceil(prompt.length * (model === 'eleven-v3' ? 1 : 0.5));
  if (tool === 'audio.sfx') {
    const variations = Math.min(4, Math.max(1, Math.round(n(params.variations, 1))));
    return Math.ceil(40 * Math.min(22, n(params.duration, 5)) * variations);
  }
  // dubbing: about 3,000 credits per minute of source (reserved generously; corrected by the next quota refresh)
  if (tool === 'audio.dub') return Math.ceil(50 * Math.min(300, n(params.duration, 60)));
  if (tool === 'audio.music') return Math.ceil(15 * Math.min(180, Math.max(10, n(params.duration, 30))));
  return 0;
}
