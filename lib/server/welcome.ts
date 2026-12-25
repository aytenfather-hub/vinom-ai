import 'server-only';
import { isRealData } from '@/lib/env';
import { createServiceClient } from '@/lib/supabase/admin';
import { getDb } from '@/lib/server/db';
import { grant } from '@/lib/server/credits';
import { claimWelcomeBonus } from '@/lib/server/auth/credits-real';
import { internalUserIds } from '@/lib/server/billing/internal';
import { WELCOME_BONUS } from '@/components/auth/onboarding-options';
import {
  EXPERIENCES, GOALS, HEARD, HEARD_AI, INTERESTS, PAINS, QUESTION_STEPS, USAGES,
  type Experience, type WelcomeAnswers,
} from '@/components/auth/welcome-options';
import type { Json } from '@/lib/supabase/types';

export type WelcomeSaved = { granted: number; alreadyClaimed: boolean; balance: number; blocked?: 'email_unconfirmed' | 'signup_limit' | 'disposable_email' | 'email_used' | 'network_limit' | 'gift_taken' | 'not_free' };

/** One stored answer set (the same shape in both modes). */
type Row = {
  user_id: string; usage: string | null; goal: string | null; experience: string | null; interests: string[];
  heard_from: string | null; heard_ai: string | null; pain: string | null; username_changed: boolean;
  skipped_steps: string[]; skipped_all: boolean; locale: string | null; completed_at: string | null; created_at: string;
};

const g = globalThis as unknown as { __vinomWelcome?: Map<string, Row> };
const demoRows = () => (g.__vinomWelcome ??= new Map());

function toRow(userId: string, a: WelcomeAnswers & { usernameChanged?: boolean }, locale: 'ar' | 'en', now: string): Row {
  return {
    user_id: userId,
    usage: a.usage ?? null,
    goal: a.goal ?? null,
    experience: a.experience ?? null,
    interests: [...new Set(a.interests ?? [])],
    heard_from: a.heardFrom ?? null,
    heard_ai: a.heardFrom === 'ai' ? a.heardAi ?? null : null, // the AI question is asked only after «an AI assistant»
    pain: a.pain ?? null,
    username_changed: !!a.usernameChanged,
    skipped_steps: [...new Set(a.skipped)],
    skipped_all: a.skippedAll,
    locale,
    completed_at: now,
    created_at: now,
  };
}

/**
 * Save the welcome answers for the signed-in person (the id comes from the validated session, never the body),
 * remember their experience level and interests on the profile, mark them onboarded, and hand out the existing
 * one-time welcome gift (same rules as before: confirmed email, not flagged; idempotent). No new credits.
 */
export async function saveWelcome(userId: string, a: WelcomeAnswers & { usernameChanged?: boolean }, locale: 'ar' | 'en'): Promise<WelcomeSaved> {
  const now = new Date().toISOString();
  const row = toRow(userId, a, locale, now);
  if (isRealData()) {
    const sb = createServiceClient();
    const { created_at: _c, ...upsert } = row;
    const { error } = await sb.from('onboarding_answers').upsert({ ...upsert, updated_at: now }, { onConflict: 'user_id' });
    if (error) throw error;
    const { data: p, error: pe } = await sb.from('profiles').select('preferences, onboarded_at').eq('user_id', userId).single();
    if (pe) throw pe;
    const prefs = p.preferences && typeof p.preferences === 'object' && !Array.isArray(p.preferences) ? (p.preferences as Record<string, Json>) : {};
    const next: Record<string, Json> = { ...prefs };
    if (a.experience) next.experience = a.experience;
    if (row.interests.length) next.onboarding = { ...(typeof prefs.onboarding === 'object' && prefs.onboarding && !Array.isArray(prefs.onboarding) ? prefs.onboarding : {}), interests: row.interests };
    const { error: ue } = await sb.from('profiles').update({ preferences: next as NonNullable<Json>, onboarded_at: p.onboarded_at ?? now }).eq('user_id', userId);
    if (ue) throw ue;
    return claimWelcomeBonus(userId);
  }
  demoRows().set(userId, row);
  const db = getDb();
  const profile = db.profiles.get(userId);
  if (profile) {
    if (row.interests.length) profile.interests = row.interests;
    profile.onboarded = true;
  }
  const prefs = db.preferences.get(userId);
  if (prefs && a.experience) prefs.experience = a.experience;
  const ref = `welcome:${userId}`;
  const already = db.ledger.some((l) => l.userId === userId && l.ref === ref);
  if (!already) grant(userId, WELCOME_BONUS, 'bonus', 'Welcome gift', ref);
  return { granted: already ? 0 : WELCOME_BONUS, alreadyClaimed: already, balance: db.wallets.get(userId)?.balance ?? 0 };
}

/** The saved experience level (settings shows it; the app home adapts to it). */
export function isExperience(v: unknown): v is Experience {
  return typeof v === 'string' && (EXPERIENCES as readonly string[]).includes(v);
}

type Count = { key: string; n: number };
export type WelcomeStats = {
  days: number;
  total: number;
  skippedAll: number;
  /** how many people answered each question (not skipped) */
  answered: Record<(typeof QUESTION_STEPS)[number], number>;
  usage: Count[]; goal: Count[]; experience: Count[]; interests: Count[]; heardFrom: Count[]; heardAi: Count[]; pain: Count[];
  usernameChanged: number;
};

const tally = (keys: readonly string[], values: (string | null)[]): Count[] =>
  keys.map((key) => ({ key, n: values.filter((v) => v === key).length })).sort((x, y) => y.n - x.n);

/** Admin → Welcome answers: counts per answer over the last `days` days (the owner's own accounts left out). */
export async function welcomeStats(days: number): Promise<WelcomeStats> {
  const since = new Date(Date.now() - days * 864e5).toISOString();
  let rows: Row[];
  if (isRealData()) {
    const [{ data, error }, internal] = await Promise.all([
      createServiceClient().from('onboarding_answers')
        .select('user_id, usage, goal, experience, interests, heard_from, heard_ai, pain, username_changed, skipped_steps, skipped_all, locale, completed_at, created_at')
        .gte('created_at', since).order('created_at', { ascending: false }).limit(20000),
      internalUserIds(),
    ]);
    if (error) throw error;
    rows = (data ?? []).filter((r) => !internal.has(r.user_id));
  } else {
    rows = [...demoRows().values()].filter((r) => r.created_at >= since);
  }
  // answered = has a value (someone can answer a few steps and then «skip all»: those answers still count)
  const has: Record<(typeof QUESTION_STEPS)[number], (r: Row) => boolean> = {
    usage: (r) => !!r.usage, goal: (r) => !!r.goal, experience: (r) => !!r.experience, try: (r) => r.interests.length > 0,
    heard: (r) => !!r.heard_from, pain: (r) => !!r.pain, username: (r) => !r.skipped_steps.includes('username'),
  };
  const answered = Object.fromEntries(QUESTION_STEPS.map((s) => [s, rows.filter(has[s]).length])) as WelcomeStats['answered'];
  return {
    days,
    total: rows.length,
    skippedAll: rows.filter((r) => r.skipped_all).length,
    answered,
    usage: tally(USAGES, rows.map((r) => r.usage)),
    goal: tally(GOALS, rows.map((r) => r.goal)),
    experience: tally(EXPERIENCES, rows.map((r) => r.experience)),
    interests: INTERESTS.map((key) => ({ key, n: rows.filter((r) => r.interests.includes(key)).length })).sort((x, y) => y.n - x.n),
    heardFrom: tally(HEARD, rows.map((r) => r.heard_from)),
    heardAi: tally(HEARD_AI, rows.map((r) => r.heard_ai)),
    pain: tally(PAINS, rows.map((r) => r.pain)),
    usernameChanged: rows.filter((r) => r.username_changed).length,
  };
}
