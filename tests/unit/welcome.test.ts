import { beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { getDb, resetDb } from '@/lib/server/db';
import { DEMO_USERS } from '@/lib/server/seed';
import { saveWelcome, welcomeStats } from '@/lib/server/welcome';
import { WELCOME_BONUS } from '@/components/auth/onboarding-options';
import {
  EXPERIENCES, GOALS, HEARD, HEARD_AI, PAINS, PAIN_FEATURE, QUESTION_STEPS, USAGES, WELCOME_STEPS, forYouLinks, LEVEL_PICKS,
} from '@/components/auth/welcome-options';
import { preferencesPatchSchema } from '@/components/settings/schemas';
import { adminNav } from '@/config/nav';

const root = path.resolve(import.meta.dirname, '../..');
const read = (p: string) => fs.readFileSync(path.join(root, p), 'utf8');
const migration = read('supabase/migrations/20261223190000_onboarding_answers.sql');
const msgs = (l: 'en' | 'ar', ns: string) => JSON.parse(read(`messages/${l}/${ns}.json`));

/** The values a CHECK (col in ('a','b',…)) constraint allows. */
const checkValues = (col: string) => {
  const m = migration.match(new RegExp(`${col} text check \\(${col} in \\(([^)]*)\\)\\)`));
  return m ? m[1].split(',').map((s) => s.trim().replace(/'/g, '')) : [];
};

describe('welcome questions: data shape', () => {
  it('has 8 steps, the last one the finish screen, 7 of them skippable questions', () => {
    expect(WELCOME_STEPS).toHaveLength(8);
    expect(WELCOME_STEPS.at(-1)).toBe('finish');
    expect(QUESTION_STEPS).toHaveLength(7);
  });

  it('the table allows exactly the options the screen offers', () => {
    expect(checkValues('usage')).toEqual([...USAGES]);
    expect(checkValues('goal')).toEqual([...GOALS]);
    expect(checkValues('experience')).toEqual([...EXPERIENCES]);
    expect(checkValues('heard_from')).toEqual([...HEARD]);
    expect(checkValues('heard_ai')).toEqual([...HEARD_AI]);
    expect(checkValues('pain')).toEqual([...PAINS]);
  });

  it('the migration is additive, has RLS (own row + admin read) and adds the flag switched off', () => {
    expect(migration).not.toMatch(/\b(drop table|drop column|delete from|truncate|alter table [^;]* drop)\b/i);
    expect(migration).toMatch(/enable row level security/);
    expect(migration).toMatch(/for select using \(user_id = \(select auth\.uid\(\)\) or \(select private\.is_admin\(\)\)\)/);
    expect(migration).toMatch(/for insert with check \(user_id = \(select auth\.uid\(\)\)\)/);
    expect(migration).toMatch(/for update using \(user_id = \(select auth\.uid\(\)\)\) with check \(user_id = \(select auth\.uid\(\)\)\)/);
    expect(migration).not.toMatch(/for delete/);
    expect(migration).toMatch(/\('onboarding\.welcome_v2', '[^']+', false, 0\)/);
  });

  it('every option has words in Arabic and English', () => {
    for (const l of ['en', 'ar'] as const) {
      const w = msgs(l, 'auth').welcome;
      for (const k of USAGES) expect(w.usage.options[k].title).toBeTruthy();
      for (const k of GOALS) expect(w.goal.options[k]).toBeTruthy();
      for (const k of EXPERIENCES) expect(w.experience.options[k].title).toBeTruthy();
      for (const k of HEARD) expect(w.heard.options[k]).toBeTruthy();
      for (const k of HEARD_AI) expect(w.heard.ai[k]).toBeTruthy();
      for (const k of PAINS) {
        expect(w.pain.options[k]).toBeTruthy();
        expect(w.pain.cards[k].title && w.pain.cards[k].body && w.pain.cards[k].cta).toBeTruthy();
      }
      for (const k of EXPERIENCES) expect(msgs(l, 'settings').experience.options[k]).toBeTruthy();
    }
  });

  it('the finish screen promises the daily free credits and a Start button, and no payment', () => {
    expect(msgs('ar', 'auth').welcome.finish.start).toBe('ابدأ');
    expect(msgs('en', 'auth').welcome.finish.daily).toContain('{n}');
    const flow = read('components/auth/welcome-flow.tsx');
    expect(flow).not.toMatch(/pricing|upgrade|topup|checkout|usePaymentsLive/i);
    // pain cards link to pages that work today
    for (const href of Object.values(PAIN_FEATURE).map((x) => x.href)) expect(href).toMatch(/^\/(pricing|models|app\/apps|app\/audio\?tab=tts|app\/image|help\/create-your-first-image)$/);
  });
});

describe('saveWelcome (demo)', () => {
  beforeEach(() => resetDb());

  it('saves the answers, keeps the experience level, marks onboarded and gives the existing welcome gift once', async () => {
    const id = DEMO_USERS.free;
    const db = getDb();
    const before = db.wallets.get(id)!.balance;
    const r1 = await saveWelcome(id, { usage: 'work', goal: 'sell', experience: 'new', interests: ['video', 'video', 'ads'], heardFrom: 'ai', heardAi: 'claude', pain: 'price', skipped: [], skippedAll: false }, 'ar');
    const gift = db.ledger.some((l) => l.userId === id && l.ref === `welcome:${id}`);
    expect(gift).toBe(true);
    expect(r1.balance).toBe(db.wallets.get(id)!.balance);
    expect(db.preferences.get(id)!.experience).toBe('new');
    expect(db.profiles.get(id)!.interests).toEqual(['video', 'ads']);
    expect(db.profiles.get(id)!.onboarded).toBe(true);
    // a second save never pays out again
    const mid = db.wallets.get(id)!.balance;
    const r2 = await saveWelcome(id, { skipped: ['usage'], skippedAll: true }, 'ar');
    expect(r2.granted).toBe(0);
    expect(r2.alreadyClaimed).toBe(true);
    expect(db.wallets.get(id)!.balance).toBe(mid);
    expect(mid - before).toBeLessThanOrEqual(WELCOME_BONUS);
  });

  it('drops the AI question unless the answer was «an AI assistant», and counts answers for the admin', async () => {
    await saveWelcome(DEMO_USERS.free, { heardFrom: 'tiktok', heardAi: 'claude', experience: 'pro', skipped: ['usage', 'goal'], skippedAll: false }, 'en');
    await saveWelcome(DEMO_USERS.pro, { heardFrom: 'ai', heardAi: 'chatgpt', experience: 'new', usernameChanged: true, skipped: [], skippedAll: false }, 'ar');
    const s = await welcomeStats(30);
    expect(s.total).toBeGreaterThanOrEqual(2);
    expect(s.heardAi.find((x) => x.key === 'claude')?.n ?? 0).toBe(0);
    expect(s.heardAi.find((x) => x.key === 'chatgpt')?.n).toBe(1);
    expect(s.experience.find((x) => x.key === 'pro')?.n).toBeGreaterThanOrEqual(1);
    expect(s.usernameChanged).toBeGreaterThanOrEqual(1);
    expect(s.answered.usage).toBe(0);
    expect(s.answered.heard).toBe(2);
    // answered then «skip all»: the earlier answers still count, so shares never pass 100%
    await saveWelcome(DEMO_USERS.free, { usage: 'work', skipped: ['goal', 'experience', 'try', 'heard', 'pain', 'username'], skippedAll: true }, 'en');
    const s2 = await welcomeStats(30);
    expect(s2.answered.usage).toBe(1);
    expect(s2.usage.reduce((a, x) => a + x.n, 0)).toBe(s2.answered.usage);
  });
});

describe('experience level', () => {
  it('can be changed in Settings (validated) and is saved on both paths', () => {
    expect(preferencesPatchSchema.safeParse({ experience: 'pro' }).success).toBe(true);
    expect(preferencesPatchSchema.safeParse({ experience: 'expert' }).success).toBe(false);
    expect(read('lib/server/auth/settings-write.ts')).toMatch(/'lowCreditThreshold', 'experience'/);
    expect(read('app/api/settings/preferences/route.ts')).toMatch(/prefs\.experience = d\.experience/);
    expect(read('components/settings/appearance-section.tsx')).toMatch(/ExperienceCard/);
  });

  it('changes what the app home suggests', () => {
    expect(forYouLinks('new', []).map((x) => x.key)).toEqual(LEVEL_PICKS.new.map((x) => x.key));
    expect(forYouLinks('pro', []).map((x) => x.key)).toContain('compare');
    expect(forYouLinks('some', [])).toEqual([]);
    // interests are added without repeats; unknown values are ignored
    const links = forYouLinks('new', ['images', 'design', 'nope']);
    expect(links.filter((x) => x.href === '/app/image')).toHaveLength(1);
    expect(links.some((x) => x.key === 'interest.nope')).toBe(false);
    expect(forYouLinks('pro', ['images', 'video', 'ads', 'music', 'voice', 'social']).length).toBeLessThanOrEqual(8);
  });
});

describe('wiring', () => {
  it('the new flow only shows with the flag on; the save API checks the flag, the session and a rate limit', () => {
    expect(read('app/[locale]/(auth)/onboarding/page.tsx')).toMatch(/if \(v2\) return <WelcomeFlow/);
    const route = read('app/api/onboarding/welcome/route.ts');
    expect(route).toMatch(/withUser\(/);
    expect(route).toMatch(/welcomeOn\(user\.id\)/);
    expect(route).toMatch(/rateLimit\('welcome:user', user\.id\)/);
    expect(route).toMatch(/\.strict\(\)/);
    const flag = read('lib/server/welcome-flag.ts');
    expect(flag).toMatch(/if \(await featureOn\(WELCOME_FLAG\)\) return true;/);
    expect(flag).toMatch(/featureOn\(welcomeTesterFlag\(userId\)\)/);
    expect(read('app/[locale]/(auth)/onboarding/page.tsx')).toMatch(/welcomeOn\(user\.id\)/);
  });

  it('the admin page is listed, admin-only and translated', () => {
    expect(adminNav).toContain('welcome');
    expect(read('app/api/admin/welcome/route.ts')).toMatch(/withAdmin\(/);
    for (const l of ['en', 'ar'] as const) expect(msgs(l, 'admin').nav.welcome).toBeTruthy();
  });
});

describe('one test account before everyone', () => {
  it('the test row is per person, like payments.tester, and the app home row / Settings card follow the same flag', async () => {
    const { welcomeTesterFlag, WELCOME_FLAG } = await import('@/components/auth/welcome-options');
    expect(WELCOME_FLAG).toBe('onboarding.welcome_v2');
    expect(welcomeTesterFlag('abc')).toBe('onboarding.welcome_v2.tester:abc');
    expect(read('app/api/catalog/route.ts')).toMatch(/\[WELCOME_FLAG\]: await welcomeFor\(\)/);
    expect(read('components/library/for-you.tsx')).toMatch(/!welcomeShown\(flags\)\) return null/);
    expect(read('components/settings/appearance-section.tsx')).toMatch(/welcomeShown\(flags\) \? <ExperienceCard \/> : null/);
  });
});

