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

/**
 * The exact words of the automatic-renewal agreement (Terms 6.3, Refund Policy 3.3): a second unticked box, shown
 * for subscriptions only. {price} and {period} are filled with the plan's price and billing period, as shown.
 */
export const RENEWAL_CONSENT_TEXT: L10nText = {
  en: 'I agree that my plan renews automatically and my card is charged {price} every {period} until I cancel. Cancelling stops the next renewal only; the current period is not refunded, except under the 14-day rule in the Refund Policy.',
  ar: 'أوافق على أن باقتي تتجدد تلقائياً وأن {price} تُخصم من بطاقتي كل {period} إلى أن ألغيها. الإلغاء يوقف التجديد التالي فقط، ولا يُردّ مبلغ الفترة الحالية إلا وفق قاعدة الـ14 يوماً في سياسة الاسترداد.',
};
export const RENEWAL_CONSENT_VERSION = 'ar-2026-12-24';
export const RENEWAL_PERIOD_WORD: Record<'en' | 'ar', Record<'month' | 'year', string>> = { en: { month: 'month', year: 'year' }, ar: { month: 'شهر', year: 'سنة' } };
/** In Arabic the price is wrapped in Unicode isolates (invisible) so it reads "$84", never "84$". */
export const isolatePrice = (locale: 'en' | 'ar', price: string) => (locale === 'ar' ? `\u2066${price}\u2069` : price);
/** The renewal sentence exactly as the buyer saw it. */
export const renewalConsentText = (locale: 'en' | 'ar', price: string, interval: 'month' | 'year') =>
  RENEWAL_CONSENT_TEXT[locale].replace('{price}', isolatePrice(locale, price)).replace('{period}', RENEWAL_PERIOD_WORD[locale][interval]);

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
