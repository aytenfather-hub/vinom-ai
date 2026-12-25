import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getDb, resetDb } from '@/lib/server/db';
import { DEMO_USERS } from '@/lib/server/seed';
import { adminReviews, decideReview, myReview, promptDue, publicReviews, rewardState, submitReview } from '@/lib/server/reviews';
import { firstName, REVIEW_FLAG, REVIEW_PROMPT_EVERY, REVIEW_REWARD, REVIEW_REWARD_CAP } from '@/config/reviews';
import type { Generation } from '@/lib/types';

const read = (p: string) => readFileSync(p, 'utf8');
const json = (p: string) => JSON.parse(read(p));
const g = globalThis as unknown as { __vinomReviews?: unknown };
const balance = (id: string) => getDb().wallets.get(id)!.balance;
const setReward = (on: boolean) => { getDb().flags.get(REVIEW_FLAG)!.enabled = on; };
const base = { stars: 5, text: 'Great results, very fast', name: 'Sara Ahmed', role: 'Designer', consent: true, locale: 'ar' as const, source: 'prompt' as const };

/** Gives a demo user n successful generations (and removes their old ones), so the rules can be checked exactly. */
function succeeded(userId: string, n: number) {
  const db = getDb();
  for (const [id, x] of db.generations) if (x.userId === userId) db.generations.delete(id);
  const any = [...db.generations.values()][0] as Generation;
  for (let i = 0; i < n; i++) db.generations.set(`g_rev_${userId}_${i}`, { ...any, id: `g_rev_${userId}_${i}`, userId, status: 'succeeded' });
}

beforeEach(() => { resetDb(); delete g.__vinomReviews; });

describe('reviews: the old example quotes are gone', () => {
  it('home copy and code carry no example quotes', () => {
    for (const l of ['ar', 'en']) {
      const t = json(`messages/${l}/home.json`).testimonials;
      expect(t.items).toBeUndefined();
      expect(t.example).toBeUndefined();
      expect(JSON.stringify(t)).not.toMatch(/توضيحية|Example quotes|not real customers/);
    }
    const more = read('app/[locale]/(marketing)/home-more.tsx');
    expect(more).not.toMatch(/testimonials/);
    expect(more).not.toMatch(/DemoTag/);
  });
  it('the home section shows real reviews or the invitation, nothing else', () => {
    const page = read('app/[locale]/(marketing)/page.tsx');
    expect(page).toMatch(/publicReviews\(REVIEW_PUBLIC_MAX\)/);
    expect(page).toMatch(/reviews\.items\.length \?/);
    expect(page).toMatch(/data-testid="reviews-invite"/);
    expect(page).toMatch(/reward\.open \? tr\('section\.inviteReward'/);
  });
  it('both languages have every review string, and the invite texts are the owner\'s words', () => {
    const ar = json('messages/ar/reviews.json');
    const en = json('messages/en/reviews.json');
    const keys = (o: Record<string, unknown>, p = ''): string[] => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? keys(v as Record<string, unknown>, `${p}${k}.`) : [`${p}${k}`]));
    expect(keys(ar).sort()).toEqual(keys(en).sort());
    expect(ar.section.inviteReward).toBe('كن من أوائل المبدعين — شاركنا تجربتك واحصل على {n} رصيد مجاني ✨');
    expect(ar.section.invite).toBe('شاركنا تجربتك ⭐');
    expect(ar.dialog.consent).toBe('أوافق على نشر تقييمي باسمي الأول ومهنتي');
  });
});

describe('reviews: saving and publishing', () => {
  it('nothing is public until approved, and only with consent', async () => {
    expect((await submitReview(DEMO_USERS.free, base)).code).toBe('ok');
    expect((await publicReviews()).items).toHaveLength(0);
    const id = (await adminReviews('pending')).items[0].id;
    expect(await decideReview(DEMO_USERS.admin, id, 'approved')).toBe('pending');
    const pub = await publicReviews();
    expect(pub.items).toHaveLength(1);
    expect(pub.items[0]).toMatchObject({ name: 'Sara', role: 'Designer', stars: 5, text: 'Great results, very fast' });
    expect(pub.items[0]).not.toHaveProperty('userId');
    await decideReview(DEMO_USERS.admin, id, 'rejected');
    expect((await publicReviews()).items).toHaveLength(0);
  });
  it('the consent box is required, and one review per account', async () => {
    expect((await submitReview(DEMO_USERS.free, { ...base, consent: false })).code).toBe('invalid');
    expect((await submitReview(DEMO_USERS.free, base)).code).toBe('ok');
    expect((await submitReview(DEMO_USERS.free, { ...base, stars: 1 })).code).toBe('already');
    expect((await myReview(DEMO_USERS.free))?.status).toBe('pending');
  });
  it('first name only is published', () => {
    expect(firstName('  Sara   Ahmed Ali ')).toBe('Sara');
    expect(firstName('ريم')).toBe('ريم');
  });
  it('newest first, at most 6 on the home page', async () => {
    const users = [DEMO_USERS.free, DEMO_USERS.pro, DEMO_USERS.admin, ...[...getDb().users.keys()].filter((u) => !Object.values(DEMO_USERS).includes(u as never))].slice(0, 8);
    for (const u of users) await submitReview(u, { ...base, name: `N${u}` });
    for (const r of (await adminReviews('all')).items) await decideReview(DEMO_USERS.admin, r.id, 'approved');
    const pub = await publicReviews();
    expect(pub.items.length).toBe(Math.min(6, users.length));
    expect(pub.total).toBe(users.length);
    const dates = pub.items.map((r) => r.createdAt);
    expect([...dates].sort().reverse()).toEqual(dates);
  });
});

describe('reviews: the reward', () => {
  it('off by default: a review is saved, no credits', async () => {
    succeeded(DEMO_USERS.free, 1);
    const before = balance(DEMO_USERS.free);
    expect((await rewardState()).open).toBe(false);
    expect((await submitReview(DEMO_USERS.free, base)).rewarded).toBe(0);
    expect(balance(DEMO_USERS.free)).toBe(before);
  });
  it(`switch on: ${REVIEW_REWARD} credits for a written review (even a 1-star one), once, after a successful generation`, async () => {
    setReward(true);
    succeeded(DEMO_USERS.free, 1);
    const before = balance(DEMO_USERS.free);
    expect((await submitReview(DEMO_USERS.free, { ...base, stars: 1, text: 'Too slow for my needs' })).rewarded).toBe(REVIEW_REWARD);
    expect(balance(DEMO_USERS.free)).toBe(before + REVIEW_REWARD);
    expect(getDb().ledger.filter((l) => l.ref === `review:${DEMO_USERS.free}`)).toHaveLength(1);
  });
  it('no reward without a successful generation, or without written text', async () => {
    setReward(true);
    succeeded(DEMO_USERS.free, 0);
    expect((await submitReview(DEMO_USERS.free, base)).rewarded).toBe(0);
    succeeded(DEMO_USERS.pro, 3);
    expect((await submitReview(DEMO_USERS.pro, { ...base, text: '' })).rewarded).toBe(0);
  });
  it(`stops by itself after ${REVIEW_REWARD_CAP} rewards; reviews keep coming`, async () => {
    setReward(true);
    // fill the counter to the cap with saved rewarded reviews
    await submitReview(DEMO_USERS.admin, { ...base, text: '' });
    const store = g.__vinomReviews as { rows: Map<string, Record<string, unknown>> };
    const any = [...store.rows.values()][0];
    for (let i = 0; i < REVIEW_REWARD_CAP; i++) store.rows.set(`r${i}`, { ...any, id: `r${i}`, user_id: `u_fill_${i}`, reward_given: true });
    expect(await rewardState()).toMatchObject({ on: true, open: false, given: REVIEW_REWARD_CAP });
    succeeded(DEMO_USERS.free, 2);
    const r = await submitReview(DEMO_USERS.free, base);
    expect(r).toEqual({ code: 'ok', rewarded: 0 });
  });
});

describe('reviews: the window after a generation', () => {
  it(`first success, then at most once every ${REVIEW_PROMPT_EVERY}, never after a review`, async () => {
    const u = DEMO_USERS.free;
    succeeded(u, 0);
    expect(await promptDue(u)).toBe(false);
    succeeded(u, 1);
    expect(await promptDue(u)).toBe(true);
    expect(await promptDue(u)).toBe(false);
    succeeded(u, REVIEW_PROMPT_EVERY);
    expect(await promptDue(u)).toBe(false);
    succeeded(u, 1 + REVIEW_PROMPT_EVERY);
    // 5 more successes but the same week: not again (at most once every 7 days)
    expect(await promptDue(u)).toBe(false);
    vi.useFakeTimers({ now: Date.now() + 8 * 86_400_000, toFake: ['Date'] });
    try { expect(await promptDue(u)).toBe(true); } finally { vi.useRealTimers(); }
    await submitReview(u, base);
    succeeded(u, 1 + 3 * REVIEW_PROMPT_EVERY);
    expect(await promptDue(u)).toBe(false);
  });
});

describe('reviews: database and routes', () => {
  const sql = read('supabase/migrations/20261224100000_testimonials.sql');
  it('additive migration with RLS, a once-only ledger index, a lock and the switch off', () => {
    expect(sql).not.toMatch(/\bdrop table\b|\bdelete from\b|\btruncate\b|alter table [^;]* drop column/i);
    expect(sql).toMatch(/alter table public\.testimonials enable row level security/);
    expect(sql).toMatch(/alter table public\.testimonial_prompts enable row level security/);
    expect(sql).toMatch(/create unique index if not exists credit_ledger_review_once/);
    expect(sql).toMatch(/pg_advisory_xact_lock\(hashtext\('vinom\.testimonial_reward'\)\)/);
    expect(sql).toMatch(/v_given < p_reward_cap/);
    expect(sql).toMatch(/v_gens > 0/);
    expect(sql).toMatch(/\('reviews\.reward', '[^']*', false, 100\)/);
    expect(sql).toMatch(/status in \('pending', 'approved', 'rejected'\)/);
  });
  it('public reads only approved + consented reviews', () => {
    expect(read('lib/server/reviews.ts')).toMatch(/\.eq\('status', 'approved'\)\.eq\('consent', true\)/);
  });
  it('the client never sends the reward; impersonation cannot write a review; admin cannot edit the text', () => {
    const route = read('app/api/reviews/route.ts');
    expect(route).not.toMatch(/reward[A-Za-z]*:\s*z\./);
    expect(route).toMatch(/if \(user\.impersonator\) return fail\(403/);
    expect(route).toMatch(/consent: z\.literal\(true\)/);
    expect(route).toMatch(/rateLimit\('review:user'/);
    const admin = read('app/api/admin/reviews/route.ts');
    expect(admin).toMatch(/z\.object\(\{ id: z\.string\(\)\.min\(1\)\.max\(64\), status: z\.enum/);
    expect(admin).not.toMatch(/text:/);
    expect(admin).toMatch(/auditReal\(admin, `review\.\$\{status\}`/);
  });
});
