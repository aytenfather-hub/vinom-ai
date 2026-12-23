import { describe, expect, it } from 'vitest';
import { estimateElevenCredits, LOW_CREDITS_DEFAULT, lowCreditsFloor, parseElevenSubscription, PAUSE_BELOW } from '@/lib/server/gen/quota-math';

describe('ElevenLabs quota', () => {
  const now = new Date('2026-12-19T00:00:00Z');

  it('reads used / limit / renewal from /v1/user/subscription', () => {
    const q = parseElevenSubscription({ tier: 'starter', character_count: 24_000, character_limit: 30_000, next_character_count_reset_unix: 1_798_502_400, status: 'active' }, now);
    expect(q).toMatchObject({ used: 24_000, limit: 30_000, remaining: 6_000, pct: 80, tier: 'starter', status: 'active', exhausted: false });
    expect(q.resetAt).toBe(new Date(1_798_502_400 * 1000).toISOString());
    expect(q.checkedAt).toBe(now.toISOString());
  });

  it('reads the voice slots and cloning rights (for the voice library)', () => {
    const q = parseElevenSubscription({ voice_limit: 10, voice_slots_used: 3, can_use_instant_voice_cloning: true, can_use_professional_voice_cloning: false }, now);
    expect(q).toMatchObject({ voiceSlots: 10, voiceSlotsUsed: 3, canCloneInstant: true, canCloneProfessional: false });
    expect(parseElevenSubscription({}, now)).toMatchObject({ voiceSlots: null, voiceSlotsUsed: null, canCloneInstant: null });
  });

  it('is exhausted when fewer than PAUSE_BELOW credits are left', () => {
    expect(parseElevenSubscription({ character_count: 30_000 - PAUSE_BELOW + 1, character_limit: 30_000 }, now).exhausted).toBe(true);
    expect(parseElevenSubscription({ character_count: 30_000 - PAUSE_BELOW, character_limit: 30_000 }, now).exhausted).toBe(false);
    expect(parseElevenSubscription({ character_count: 31_000, character_limit: 30_000 }, now)).toMatchObject({ remaining: 0, pct: 100, exhausted: true });
  });

  it('unknown numbers never pause audio', () => {
    const q = parseElevenSubscription({ tier: 'starter' }, now);
    expect(q).toMatchObject({ used: null, limit: null, remaining: null, pct: null, exhausted: false });
  });

  it('estimates the credits one job uses', () => {
    expect(estimateElevenCredits('audio.tts', 'eleven-flash-v2-5', {}, 'x'.repeat(82))).toBe(41); // measured: 33
    expect(estimateElevenCredits('audio.tts', 'eleven-v3', {}, 'x'.repeat(150))).toBe(150);
    expect(estimateElevenCredits('audio.sfx', 'eleven-sfx', { duration: 5, variations: 2 }, 'boom')).toBe(400);
    expect(estimateElevenCredits('audio.sfx', 'eleven-sfx', { duration: 99, variations: 9 }, 'boom')).toBe(40 * 22 * 4);
    expect(estimateElevenCredits('audio.music', 'eleven-music', { duration: 30 }, 'calm')).toBe(450);
    expect(estimateElevenCredits('image.create', 'flux-schnell', {}, 'cat')).toBe(0);
  });
});

describe('lowCreditsFloor', () => {
  it('defaults to 8,000 when the setting is missing or invalid', () => {
    expect(LOW_CREDITS_DEFAULT).toBe(8000);
    expect(lowCreditsFloor(null)).toBe(8000);
    expect(lowCreditsFloor(undefined)).toBe(8000);
    expect(lowCreditsFloor('abc')).toBe(8000);
    expect(lowCreditsFloor(-5)).toBe(8000);
  });
  it('uses the admin setting when it is a number', () => {
    expect(lowCreditsFloor(5000)).toBe(5000);
    expect(lowCreditsFloor('12000')).toBe(12000);
    expect(lowCreditsFloor(0)).toBe(0);
  });
});
