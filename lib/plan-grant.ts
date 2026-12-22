import type { PlanId } from '@/lib/types';

/**
 * A paid plan with no Stripe subscription behind it was given by an admin (staging tests, comps). It lasts until its
 * `current_period_end`; after that the account is on Free again. A plan paid through Stripe is kept as Stripe says.
 * (The free plan itself is stored as ending ~100 years ahead.)
 */
export type PlanRow = { plan_id?: string | null; stripe_subscription_id?: string | null; current_period_end?: string | null };
/** The columns to read for effectivePlanId(). */
export const PLAN_COLUMNS = 'plan_id, stripe_subscription_id, current_period_end';

export const isGrantedPlan = (row: PlanRow | null | undefined) => !!row?.plan_id && row.plan_id !== 'free' && !row.stripe_subscription_id;

export function effectivePlanId(row: PlanRow | null | undefined, now = Date.now()): PlanId {
  const id = (row?.plan_id ?? 'free') as PlanId;
  if (isGrantedPlan(row) && row?.current_period_end && Date.parse(row.current_period_end) <= now) return 'free';
  return id;
}
