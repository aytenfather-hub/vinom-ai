import 'server-only';
import { isRealData } from '@/lib/env';
import { createServiceClient } from '@/lib/supabase/admin';
import { getDb } from '@/lib/server/db';
import { grant } from '@/lib/server/credits';
import { flagMap } from '@/lib/server/flags';
import {
  firstName, REVIEW_FLAG, REVIEW_MIN_TEXT, REVIEW_PROMPT_DAYS, REVIEW_PROMPT_EVERY, reviewPromptAllowed, REVIEW_PUBLIC_MAX, REVIEW_REWARD, REVIEW_REWARD_CAP,
} from '@/config/reviews';

/**
 * Customer reviews. Public pages show only reviews whose author agreed to publish (consent) AND an admin approved;
 * staff can approve or reject but never change the customer's words. The reward (5 credits, once per person,
 * first 100 only, after at least one successful generation, behind the reviews.reward switch) is decided by
 * submit_testimonial inside one database transaction. Demo builds keep the same rules in process memory.
 */
export type ReviewStatus = 'pending' | 'approved' | 'rejected';
export type PublicReview = { id: string; name: string; role: string | null; stars: number; text: string | null; createdAt: string };
export type AdminReview = PublicReview & {
  userId: string; status: ReviewStatus; consent: boolean; rewardGiven: boolean; locale: string | null; source: string | null; reviewedAt: string | null;
};
export type MyReview = { stars: number; text: string | null; name: string; role: string | null; status: ReviewStatus; rewardGiven: boolean; createdAt: string } | null;
export type SubmitInput = { stars: number; text: string; name: string; role: string; consent: boolean; locale: 'ar' | 'en'; source: 'prompt' | 'section' | 'account' };
export type SubmitResult = { code: 'ok' | 'already' | 'invalid'; rewarded: number };

type Row = {
  id: string; user_id: string; stars: number; text: string | null; display_name: string; role: string | null; consent: boolean;
  status: string; reward_given: boolean; locale: string | null; source: string | null; reviewed_at: string | null; created_at: string;
};
const COLS = 'id, user_id, stars, text, display_name, role, consent, status, reward_given, locale, source, reviewed_at, created_at';

// ------------------------------------------------------------------ demo store (same rules, process memory)
const g = globalThis as unknown as { __vinomReviews?: { rows: Map<string, Row>; prompts: Map<string, number>; promptAt?: Map<string, number> } };
const demo = () => (g.__vinomReviews ??= { rows: new Map<string, Row>(), prompts: new Map<string, number>(), promptAt: new Map<string, number>() });
const demoGens = (userId: string) => [...getDb().generations.values()].filter((x) => x.userId === userId && x.status === 'succeeded').length;

const toPublic = (r: Row): PublicReview => ({ id: r.id, name: r.display_name, role: r.role, stars: r.stars, text: r.text, createdAt: r.created_at });
const toAdmin = (r: Row): AdminReview => ({
  ...toPublic(r), userId: r.user_id, status: r.status as ReviewStatus, consent: r.consent, rewardGiven: r.reward_given,
  locale: r.locale, source: r.source, reviewedAt: r.reviewed_at,
});

async function rewardSwitchOn() {
  if (!isRealData()) return getDb().flags.get(REVIEW_FLAG)?.enabled === true;
  return (await flagMap()).get(REVIEW_FLAG)?.enabled === true;
}

export async function rewardsGiven(): Promise<number> {
  if (!isRealData()) return [...demo().rows.values()].filter((r) => r.reward_given).length;
  const { data, error } = await createServiceClient().rpc('testimonial_rewards_given');
  if (error) throw error;
  return Number(data ?? 0);
}

/** Does a new written review still earn credits? (switch on and fewer than 100 rewards given) */
export async function rewardState(): Promise<{ open: boolean; on: boolean; given: number; cap: number; amount: number }> {
  const [on, given] = await Promise.all([rewardSwitchOn(), rewardsGiven()]);
  return { open: on && given < REVIEW_REWARD_CAP, on, given, cap: REVIEW_REWARD_CAP, amount: REVIEW_REWARD };
}

/** Newest approved reviews whose author agreed to publish, plus how many there are in total. */
export async function publicReviews(limit = REVIEW_PUBLIC_MAX, offset = 0): Promise<{ items: PublicReview[]; total: number }> {
  if (!isRealData()) {
    const all = [...demo().rows.values()].filter((r) => r.status === 'approved' && r.consent).sort((a, b) => b.created_at.localeCompare(a.created_at));
    return { items: all.slice(offset, offset + limit).map(toPublic), total: all.length };
  }
  const { data, error, count } = await createServiceClient().from('testimonials').select(COLS, { count: 'exact' })
    .eq('status', 'approved').eq('consent', true).order('created_at', { ascending: false }).range(offset, offset + limit - 1);
  if (error) throw error;
  return { items: ((data ?? []) as Row[]).map(toPublic), total: count ?? 0 };
}

export async function myReview(userId: string): Promise<MyReview> {
  let r: Row | undefined;
  if (!isRealData()) r = [...demo().rows.values()].find((x) => x.user_id === userId);
  else {
    const { data, error } = await createServiceClient().from('testimonials').select(COLS).eq('user_id', userId).maybeSingle();
    if (error) throw error;
    r = (data as Row | null) ?? undefined;
  }
  return r ? { stars: r.stars, text: r.text, name: r.display_name, role: r.role, status: r.status as ReviewStatus, rewardGiven: r.reward_given, createdAt: r.created_at } : null;
}

/** One call = one showing: true on the first successful generation, then after every 5 more; never after a review. */
export async function promptDue(userId: string): Promise<boolean> {
  if (!isRealData()) {
    const d = demo();
    if ([...d.rows.values()].some((r) => r.user_id === userId)) return false;
    const n = demoGens(userId);
    const at = (d.promptAt ??= new Map());
    if (!reviewPromptAllowed({ reviewed: false, successes: n, lastCount: d.prompts.get(userId), lastAt: at.get(userId), now: Date.now(), weekly: true })) return false;
    d.prompts.set(userId, n);
    at.set(userId, Date.now());
    return true;
  }
  // at most once every 7 days (flag reviews.prompt_weekly); off → the earlier rule, every 5 successes
  if ((await flagMap()).get('reviews.prompt_weekly')?.enabled === true) {
    const { data, error } = await createServiceClient().rpc('testimonial_prompt_due_weekly' as 'testimonial_prompt_due', { p_user: userId, p_every: REVIEW_PROMPT_EVERY, p_days: REVIEW_PROMPT_DAYS } as never);
    if (error) throw error;
    return data === true;
  }
  const { data, error } = await createServiceClient().rpc('testimonial_prompt_due', { p_user: userId, p_every: REVIEW_PROMPT_EVERY });
  if (error) throw error;
  return data === true;
}

export async function submitReview(userId: string, input: SubmitInput): Promise<SubmitResult> {
  const name = firstName(input.name);
  const text = input.text.trim();
  const role = input.role.trim();
  const on = await rewardSwitchOn();
  if (!isRealData()) {
    const d = demo();
    if (!input.consent || !name || input.stars < 1 || input.stars > 5) return { code: 'invalid', rewarded: 0 };
    if ([...d.rows.values()].some((r) => r.user_id === userId)) return { code: 'already', rewarded: 0 };
    const given = [...d.rows.values()].filter((r) => r.reward_given).length;
    const reward = on && text.length >= REVIEW_MIN_TEXT && demoGens(userId) > 0 && given < REVIEW_REWARD_CAP;
    const id = `rev_${crypto.randomUUID().slice(0, 8)}`;
    d.rows.set(id, {
      id, user_id: userId, stars: input.stars, text: text || null, display_name: name, role: role || null, consent: true, status: 'pending',
      reward_given: reward, locale: input.locale, source: input.source, reviewed_at: null, created_at: new Date().toISOString(),
    });
    if (reward) grant(userId, REVIEW_REWARD, 'bonus', 'Thank-you for your review', `review:${userId}`);
    return { code: 'ok', rewarded: reward ? REVIEW_REWARD : 0 };
  }
  const { data, error } = await createServiceClient().rpc('submit_testimonial', {
    p_user: userId, p_stars: input.stars, p_text: text || null, p_name: name, p_role: role || null, p_consent: input.consent,
    p_locale: input.locale, p_source: input.source, p_reward_on: on, p_reward_amount: REVIEW_REWARD, p_reward_cap: REVIEW_REWARD_CAP, p_min_text: REVIEW_MIN_TEXT,
  });
  if (error) throw error;
  const row = (Array.isArray(data) ? data[0] : data) as { code: string; rewarded: number } | undefined;
  const code = row?.code === 'already' || row?.code === 'invalid' ? row.code : 'ok';
  return { code, rewarded: Number(row?.rewarded ?? 0) };
}

// ------------------------------------------------------------------ admin
export async function adminReviews(status: ReviewStatus | 'all'): Promise<{ items: AdminReview[]; counts: Record<ReviewStatus, number> }> {
  let rows: Row[];
  if (!isRealData()) rows = [...demo().rows.values()].sort((a, b) => b.created_at.localeCompare(a.created_at));
  else {
    const { data, error } = await createServiceClient().from('testimonials').select(COLS).order('created_at', { ascending: false }).limit(500);
    if (error) throw error;
    rows = (data ?? []) as Row[];
  }
  const counts = { pending: 0, approved: 0, rejected: 0 } as Record<ReviewStatus, number>;
  for (const r of rows) counts[r.status as ReviewStatus] += 1;
  return { items: rows.filter((r) => status === 'all' || r.status === status).map(toAdmin), counts };
}

/** Approve or reject (or move back to waiting). The customer's words are never edited. Returns the old status. */
export async function decideReview(actorId: string, id: string, status: ReviewStatus): Promise<ReviewStatus | null> {
  const now = new Date().toISOString();
  if (!isRealData()) {
    const r = demo().rows.get(id);
    if (!r) return null;
    const from = r.status as ReviewStatus;
    Object.assign(r, { status, reviewed_at: now });
    return from;
  }
  const sb = createServiceClient();
  const { data: cur, error: e1 } = await sb.from('testimonials').select('status').eq('id', id).maybeSingle();
  if (e1) throw e1;
  if (!cur) return null;
  const { error } = await sb.from('testimonials').update({ status, reviewed_by: actorId, reviewed_at: now }).eq('id', id);
  if (error) throw error;
  return cur.status as ReviewStatus;
}
