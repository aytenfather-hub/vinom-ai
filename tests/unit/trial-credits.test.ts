import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { plans, TRIAL_CREDITS, TRIAL_DAYS, TRIAL_NOTICE_DAYS } from '@/config/plans';
import { isDisposableEmail } from '@/lib/disposable-email';
import { trialCreditsEndingEmail, trialCreditsExpiredEmail, trialCreditsOutEmail } from '@/lib/server/email/billing-templates';
import { renderLayout } from '@/lib/server/email/templates';

/**
 * The free trial (Dec 2026): 50 credits once after email confirmation, expiring after 30 days, never renewed, no daily
 * grant. The money side runs in the database (grant_trial_credits / expire_trial_credits, migration 20261224010000) and
 * was checked there; these tests hold the rules the code and the copy depend on.
 */
describe('free trial: one source of numbers', () => {
  const free = plans.find((p) => p.id === 'free')!;
  it('50 credits, 30 days, notice 3 days before, and no daily grant', () => {
    expect(TRIAL_CREDITS).toBe(50);
    expect(TRIAL_DAYS).toBe(30);
    expect(TRIAL_NOTICE_DAYS).toBe(3);
    expect(free.trialCredits).toBe(TRIAL_CREDITS);
    expect(free.dailyFreeCredits).toBeUndefined();
    for (const p of plans.filter((x) => x.id !== 'free')) expect(p.trialCredits, p.id).toBeUndefined();
  });

  it('the server grants the configured amount and days (never a typed number)', () => {
    const src = readFileSync(join(process.cwd(), 'lib/server/auth/credits-real.ts'), 'utf8');
    expect(src).toContain('p_amount: TRIAL_CREDITS');
    expect(src).toContain('p_days: TRIAL_DAYS');
  });

  it('the Terms state the same numbers', () => {
    const en = readFileSync(join(process.cwd(), 'content/legal/en/terms.md'), 'utf8');
    const ar = readFileSync(join(process.cwd(), 'content/legal/ar/terms.md'), 'utf8');
    expect(en).toContain(`**${TRIAL_CREDITS} Credits**`);
    expect(en).toContain(`**expire ${TRIAL_DAYS} days after they are given**`);
    expect(ar).toContain(`**${TRIAL_CREDITS} وحدة رصيد**`);
    expect(ar).toContain(`**تنتهي صلاحيته بعد ${TRIAL_DAYS} يوماً من منحه**`);
  });
});

describe('free trial: no "credits every day" left anywhere a customer reads', () => {
  const files = (dir: string, out: string[] = []): string[] => {
    for (const f of readdirSync(dir)) {
      const p = join(dir, f);
      if (statSync(p).isDirectory()) files(p, out);
      else out.push(p);
    }
    return out;
  };
  const DAILY = /credits (every|a|per) day|daily (free )?credits|free daily|رصيد (مجاني )?كل يوم|رصيد يومي|نقاط كل يوم|نقاط يومياً|رصيد \/ يومياً|\{n\} يومياً/i;

  it('messages (except the admin pages and old ledger labels)', () => {
    // allowed: names of old ledger rows ("Daily free credits" given before the trial) and the unused comparison label kept for history
    const allowed = new Set(['credits.json:desc.daily', 'credits.json:kinds.daily_grant', 'credits.json:daily_grant', 'pricing.json:compare.rows.dailyFreeCredits']);
    const bad: string[] = [];
    for (const l of ['en', 'ar']) {
      for (const f of files(join(process.cwd(), 'messages', l))) {
        if (f.endsWith('admin.json') || f.endsWith('dev.json')) continue;
        const walk = (o: unknown, key: string) => {
          if (typeof o === 'string') {
            const name = `${f.split(/[\\/]/).pop()}:${key}`;
            if (DAILY.test(o) && !allowed.has(name) && ![...allowed].some((a) => name.endsWith(a.split(':')[1]))) bad.push(`${l}/${name}: ${o}`);
          } else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) walk(v, key ? `${key}.${k}` : k);
        };
        walk(JSON.parse(readFileSync(f, 'utf8')), '');
      }
    }
    expect(bad).toEqual([]);
  });

  it('help, blog, llms.txt source and current legal texts', () => {
    for (const f of ['lib/content/help.ts', 'lib/content/blog.ts', 'lib/seo/llms.ts', 'content/legal/en/terms.md', 'content/legal/ar/terms.md']) {
      expect(readFileSync(join(process.cwd(), f), 'utf8'), f).not.toMatch(DAILY);
    }
  });
});

describe('free trial: temporary email addresses are refused', () => {
  it('known disposable domains and their subdomains', () => {
    expect(isDisposableEmail('someone@mailinator.com')).toBe(true);
    expect(isDisposableEmail('SOMEONE@Mailinator.com')).toBe(true);
    expect(isDisposableEmail('x@inbox.mailinator.com')).toBe(true);
    expect(isDisposableEmail('x@guerrillamail.com')).toBe(true);
    expect(isDisposableEmail('x@10minutemail.com')).toBe(true);
  });
  it('real providers pass', () => {
    for (const e of ['a@gmail.com', 'a.b+tag@googlemail.com', 'a@outlook.com', 'a@icloud.com', 'a@yahoo.com', 'a@company.sa', 'info@vinomai.com']) expect(isDisposableEmail(e), e).toBe(false);
  });
  it('the signup route checks it before creating the account', () => {
    const src = readFileSync(join(process.cwd(), 'app/api/auth/signup/route.ts'), 'utf8');
    const check = src.indexOf('isDisposableEmail(');
    expect(check).toBeGreaterThan(0);
    expect(src.indexOf('auth.signUp') === -1 || check < src.indexOf('auth.signUp')).toBe(true);
  });
});

describe('free trial emails (ar/en, VINOM layout)', () => {
  const SITE = 'https://vinomai.com';
  it('3 days before: the owner’s subject, balance, date and the starting price', () => {
    const ar = trialCreditsEndingEmail('ar', { name: 'ليلى', balance: 32, expiresOn: '2027-01-22T21:00:00Z', fromPrice: '$9', startUrl: `${SITE}/ar/app`, plansUrl: `${SITE}/ar/pricing` });
    const en = trialCreditsEndingEmail('en', { name: 'Layla', balance: 32, expiresOn: '2027-01-22T21:00:00Z', fromPrice: '$9', startUrl: `${SITE}/en/app`, plansUrl: `${SITE}/en/pricing` });
    expect(ar.subject).toBe('رصيدك المجاني في VINOM بينتهي بعد 3 أيام ⏳');
    expect(en.subject).toBe('Your free VINOM credits expire in 3 days ⏳');
    expect(ar.button?.label).toBe('ابدأ الحين');
    expect(en.button?.label).toBe('Start now');
    const htmlAr = renderLayout('ar', SITE, ar).html;
    const htmlEn = renderLayout('en', SITE, en).html;
    expect(htmlAr).toContain('32 ✦');
    expect(htmlAr).toContain('$9');
    expect(htmlAr).toContain('dir="rtl"');
    expect(htmlEn).toContain('32 ✦');
    expect(htmlEn).toContain('plans start at $9/month');
    expect(htmlEn).toContain("22 January 2027");
  });
  it('expired and used up: no pressure, a plans button, no countdown', () => {
    for (const l of ['ar', 'en'] as const) {
      const x = trialCreditsExpiredEmail(l, { name: 'Layla', expired: 18, made: 6, days: TRIAL_DAYS, fromPrice: '$9', plansUrl: `${SITE}/${l}/pricing`, libraryUrl: `${SITE}/${l}/app/library` });
      const o = trialCreditsOutEmail(l, { name: 'Layla', fromPrice: '$9', plansUrl: `${SITE}/${l}/pricing` });
      for (const e of [x, o]) {
        expect(e.button?.url).toBe(`${SITE}/${l}/pricing`);
        const html = renderLayout(l, SITE, e).html;
        expect(html).not.toMatch(/hurry|last chance|اسرع|آخر فرصة|\d+:\d\d:\d\d/i);
      }
      expect(renderLayout(l, SITE, x).html).toContain('18 ✦');
      expect(renderLayout(l, SITE, x).html).toContain('6');
    }
  });
  it('while payments are off (no price given): no price, and the button opens the app', () => {
    for (const l of ['ar', 'en'] as const) {
      const e = trialCreditsEndingEmail(l, { name: 'Layla', balance: 5, expiresOn: '2027-01-22T21:00:00Z', fromPrice: '', startUrl: `${SITE}/${l}/app`, plansUrl: `${SITE}/${l}/pricing` });
      const x = trialCreditsExpiredEmail(l, { name: 'Layla', expired: 5, made: 0, days: TRIAL_DAYS, fromPrice: '', plansUrl: `${SITE}/${l}/pricing`, libraryUrl: `${SITE}/${l}/app/library`, appUrl: `${SITE}/${l}/app` });
      const o = trialCreditsOutEmail(l, { name: 'Layla', fromPrice: '', plansUrl: `${SITE}/${l}/pricing`, appUrl: `${SITE}/${l}/app` });
      for (const m of [e, x, o]) expect(renderLayout(l, SITE, m).html).not.toMatch(/\$\d|plans start|الباقات تبدأ/);
      expect(x.button?.url).toBe(`${SITE}/${l}/app`);
      expect(o.button?.url).toBe(`${SITE}/${l}/app`);
    }
  });
  it('onboarding names the real reason a trial is refused and never leaves the last step without a button', () => {
    const flow = readFileSync('components/auth/onboarding-flow.tsx', 'utf8');
    expect(flow).toMatch(/claimed \|\| alreadyClaimed \|\| blocked \|\| trial \?/);
    expect(readFileSync('lib/server/auth/credits-real.ts', 'utf8')).toMatch(/received \? null : \(\(await ensureTrialCredits\(userId\)\)\.blocked/);
  });
  it('the expiry email reads naturally for 1 and 2 pieces and promises no plans while payments are off', () => {
    const base = { name: 'Layla', expired: 5, days: TRIAL_DAYS, fromPrice: '', plansUrl: `${SITE}/ar/pricing`, libraryUrl: `${SITE}/ar/app/library`, appUrl: `${SITE}/ar/app` };
    const one = renderLayout('ar', SITE, trialCreditsExpiredEmail('ar', { ...base, made: 1 }));
    expect(one.text).toMatch(/عملت عمل واحد/);
    expect(one.html).not.toMatch(/الباقات متاحة/);
    expect(renderLayout('ar', SITE, trialCreditsExpiredEmail('ar', { ...base, made: 2 })).text).toMatch(/عملت عملين/);
    expect(renderLayout('en', SITE, trialCreditsExpiredEmail('en', { ...base, made: 1 })).html).not.toMatch(/Plans are there/);
  });
});
