import type { PlanId } from '@/lib/types';

/**
 * Plans with no Stripe subscription behind them:
 *  - an admin-given plan (staging tests, comps) lasts until its `current_period_end`, then the account is on Free;
 *  - an INTERNAL account (the owner's own, `internal = true`) keeps its plan for good: no charge, monthly credits like
 *    the plan (lib/server/billing/internal.ts), left out of sales, revenue and analytics reports.
 * A plan paid through Stripe is kept as Stripe says. (The free plan itself is stored as ending ~100 years ahead.)
 */
export type PlanRow = { plan_id?: string | null; stripe_subscription_id?: string | null; current_period_end?: string | null; internal?: boolean | null };
/** The columns to read for effectivePlanId(). */
export const PLAN_COLUMNS = 'plan_id, stripe_subscription_id, current_period_end, internal';

/** An admin-given, time-limited plan (not internal, not paid through Stripe). */
export const isGrantedPlan = (row: PlanRow | null | undefined) => !!row?.plan_id && row.plan_id !== 'free' && !row.stripe_subscription_id && !row.internal;

export function effectivePlanId(row: PlanRow | null | undefined, now = Date.now()): PlanId {
  const id = (row?.plan_id ?? 'free') as PlanId;
  if (isGrantedPlan(row) && row?.current_period_end && Date.parse(row.current_period_end) <= now) return 'free';
  return id;
}
