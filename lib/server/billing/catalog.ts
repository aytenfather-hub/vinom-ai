import { getPlan, topUpPacks } from '@/config/plans';
import type { PlanId } from '@/lib/types';
import type { Currency, L10nText } from '@/lib/billing/types';

/**
 * What a checkout costs, priced here on the server from config/plans. The client only names a product;
 * a price, amount or credit count in a request body is rejected before this is reached.
 */
export const CURRENCY: Currency = 'USD';

/** The exact words of the immediate-access request (Terms 7.2). Stored with every order. */
export const IMMEDIATE_ACCESS_TEXT: L10nText = {
  en: 'I request immediate access, and I understand that I lose my 14-day right to cancel once I start using the credits.',
  ar: 'أطلب البدء الفوري، وأفهم أنني أفقد حقّ الإلغاء خلال 14 يوماً بمجرد أن أبدأ باستخدام الرصيد.',
};
export const IMMEDIATE_ACCESS_VERSION = 'ia-2026-12-20';

export type PaidPlanId = Exclude<PlanId, 'free'>;
export type Interval = 'month' | 'year';

export type Product =
  | { kind: 'credits'; packId: (typeof topUpPacks)[number]['id']; credits: number; amountMinor: number; name: L10nText }
  | { kind: 'subscription'; planId: PaidPlanId; interval: Interval; monthlyCredits: number; amountMinor: number; name: L10nText };

export function packProduct(packId: string): Product | null {
  const p = topUpPacks.find((x) => x.id === packId);
  if (!p) return null;
  const credits = p.credits + p.bonus;
  return {
    kind: 'credits',
    packId: p.id,
    credits,
    amountMinor: Math.round(p.priceUsd * 100),
    name: { en: `${credits.toLocaleString('en')} credits`, ar: `${credits.toLocaleString('en')} رصيد` },
  };
}

export function planProduct(planId: string, interval: Interval): Product | null {
  if (!['basic', 'pro', 'ultimate', 'business'].includes(planId)) return null;
  const plan = getPlan(planId as PaidPlanId);
  // yearly price is quoted per month on the pricing page and billed once a year
  const amountMinor = Math.round((interval === 'year' ? plan.priceYearly * 12 : plan.priceMonthly) * 100);
  if (amountMinor <= 0) return null;
  return {
    kind: 'subscription',
    planId: plan.id as PaidPlanId,
    interval,
    monthlyCredits: plan.monthlyCredits,
    amountMinor,
    name: {
      en: `${plan.name.en} plan — ${interval === 'year' ? 'yearly' : 'monthly'}`,
      ar: `باقة ${plan.name.ar} — ${interval === 'year' ? 'سنوي' : 'شهري'}`,
    },
  };
}

/** Next renewal if bought now: one month or one year from today (what Stripe will set). */
export function nextRenewal(interval: Interval, from = new Date()): Date {
  const d = new Date(from);
  if (interval === 'year') d.setUTCFullYear(d.getUTCFullYear() + 1);
  else d.setUTCMonth(d.getUTCMonth() + 1);
  return d;
}
