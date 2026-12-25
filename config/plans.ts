import type { Plan, PlanId } from '@/lib/types';

/** Subscription plans (mock prices, USD). Phase 3: synced with Stripe/Paddle products. */
export const plans: Plan[] = [
  {
    id: 'free',
    name: { en: 'Free', ar: 'مجاني' },
    tagline: { en: 'Try VINOM with free trial credits', ar: 'جرّب ڤينوم برصيد تجربة مجاني' },
    priceMonthly: 0,
    priceYearly: 0,
    monthlyCredits: 0,
    // Free trial (owner decision, Dec 2026): granted once after the email is confirmed, expires after trialDays,
    // never renews. The old 10-a-day grant (plans.daily_free_credits in the database) is only used while the
    // switch credits.trial_v1 is off.
    trialCredits: 50,
    trialDays: 30,
    concurrency: 1,
    boostSpeed: false,
    maxResolution: '720p',
    watermark: true,
    commercialUse: false,
    teamSeats: 1,
  },
  {
    id: 'basic',
    name: { en: 'Basic', ar: 'أساسي' },
    tagline: { en: 'For casual creators', ar: 'للمبدع الهاوي' },
    priceMonthly: 9,
    priceYearly: 7,
    monthlyCredits: 300,
    concurrency: 2,
    boostSpeed: false,
    maxResolution: '1080p',
    watermark: false,
    commercialUse: true,
    teamSeats: 1,
  },
  {
    id: 'pro',
    name: { en: 'Pro', ar: 'احترافي' },
    tagline: { en: 'For creators who post daily', ar: 'لصانع المحتوى اليومي' },
    priceMonthly: 29,
    priceYearly: 23,
    monthlyCredits: 1200,
    concurrency: 4,
    boostSpeed: true,
    maxResolution: '1080p',
    watermark: false,
    commercialUse: true,
    teamSeats: 1,
    popular: true,
  },
  {
    id: 'ultimate',
    name: { en: 'Ultimate', ar: 'المتكامل' },
    tagline: { en: 'Unlock 4K and max speed', ar: 'افتح 4K وأقصى سرعة' },
    priceMonthly: 79,
    priceYearly: 63,
    monthlyCredits: 4000,
    concurrency: 8,
    boostSpeed: true,
    maxResolution: '4K',
    watermark: false,
    commercialUse: true,
    teamSeats: 1,
  },
  {
    id: 'business',
    name: { en: 'Business', ar: 'الأعمال' },
    // team seats and shared credits are not built yet (ready.team_seats): the tagline promises only what works
    tagline: { en: 'For studios and agencies', ar: 'للاستوديوهات والوكالات' },
    priceMonthly: 199,
    priceYearly: 159,
    monthlyCredits: 12000,
    concurrency: 16,
    boostSpeed: true,
    maxResolution: '4K',
    watermark: false,
    commercialUse: true,
    teamSeats: 10,
  },
];

export const getPlan = (id: PlanId) => plans.find((p) => p.id === id)!;

/** One-off credit packs (mock checkout adds them instantly). */
export const topUpPacks = [
  { id: 'pack-100', credits: 100, priceUsd: 5, bonus: 0 },
  { id: 'pack-500', credits: 500, priceUsd: 22, bonus: 25 },
  { id: 'pack-1500', credits: 1500, priceUsd: 59, bonus: 150, popular: true },
  { id: 'pack-5000', credits: 5000, priceUsd: 179, bonus: 750 },
] as const;
export type TopUpPackId = (typeof topUpPacks)[number]['id'];

/** Concurrency add-on (Increase concurrent generations) */
export const concurrencyAddOns = [
  { id: 'conc-2', extra: 2, priceUsd: 6 },
  { id: 'conc-4', extra: 4, priceUsd: 10 },
] as const;

/** Rows for the full comparison table on /pricing (values resolved per plan). */
export const comparisonRows = [
  'monthlyCredits',
  'trialCredits',
  'concurrency',
  'boostSpeed',
  'maxResolution',
  'watermark',
  'commercialUse',
  'teamSeats',
  'allModels',
  'marketingStudio',
  'filmStudio',
  'characters',
  'apiAccess',
  'prioritySupport',
] as const;

export function planFeature(plan: Plan, row: (typeof comparisonRows)[number]): string | number | boolean {
  switch (row) {
    case 'monthlyCredits': return plan.monthlyCredits;
    case 'trialCredits': return plan.trialCredits ?? false;
    case 'concurrency': return plan.concurrency;
    case 'boostSpeed': return plan.boostSpeed;
    case 'maxResolution': return plan.maxResolution;
    case 'watermark': return !plan.watermark;
    case 'commercialUse': return plan.commercialUse;
    case 'teamSeats': return plan.teamSeats;
    case 'allModels': return plan.id !== 'free';
    case 'marketingStudio': return plan.id !== 'free';
    case 'filmStudio': return ['pro', 'ultimate', 'business'].includes(plan.id);
    case 'characters': return plan.id === 'free' ? false : plan.id === 'basic' ? 1 : plan.id === 'pro' ? 5 : 20;
    case 'apiAccess': return ['ultimate', 'business'].includes(plan.id);
    case 'prioritySupport': return ['ultimate', 'business'].includes(plan.id);
  }
}

/** The free trial, from the Free plan above (one source for every page, email and llms.txt). */
export const TRIAL_CREDITS = plans.find((p) => p.id === 'free')?.trialCredits ?? 0;
export const TRIAL_DAYS = plans.find((p) => p.id === 'free')?.trialDays ?? 0;
/** Reminder email and in-app banner this many days before the trial ends. */
export const TRIAL_NOTICE_DAYS = 3;
