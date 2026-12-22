import 'server-only';
import { createServiceClient } from '@/lib/supabase/admin';
import { getPlan } from '@/config/plans';
import type { PlanId } from '@/lib/types';

/**
 * Internal accounts (subscriptions.internal = true, set by the service role only): the owner's own account.
 * - Its plan never ends and costs nothing; credits are spent like anyone's, under the same spend protection.
 * - It gets the plan's monthly credits once per calendar month (UTC), like a paying subscriber. The grant is
 *   idempotent: ref `internal:{user}:{YYYY-MM}` is unique for kind 'subscription' (credit_ledger_purchase_once),
 *   so a second call in the same month changes nothing.
 * - It is left out of sales, revenue and analytics reports (internalUserIds()).
 */
const granted = new Map<string, string>(); // userId -> month already granted (this process)

export const internalGrantRef = (userId: string, now = new Date()) => `internal:${userId}:${now.toISOString().slice(0, 7)}`;

/**
 * 'cached': this server already saw this month's grant (no database call). 'granted' / 'already': the database was
 * asked; the balance may have changed (by this call or by a parallel one), so the caller reads it again.
 */
export async function ensureInternalMonthlyCredits(userId: string, planId: PlanId, now = new Date()): Promise<'granted' | 'already' | 'cached'> {
  const month = now.toISOString().slice(0, 7);
  if (granted.get(userId) === month) return 'cached';
  const plan = getPlan(planId);
  if (!plan || plan.monthlyCredits <= 0) return 'cached';
  const { error } = await createServiceClient().rpc('grant_credits', {
    p_user: userId,
    p_amount: plan.monthlyCredits,
    p_kind: 'subscription',
    p_description: `${plan.name.en} plan · internal account · ${month} credits`,
    p_ref: internalGrantRef(userId, now),
  });
  if (error && error.code !== '23505') throw error;
  granted.set(userId, month);
  return error ? 'already' : 'granted';
}

/** The user ids of internal accounts, to leave out of sales, revenue and analytics reports. */
export async function internalUserIds(): Promise<Set<string>> {
  const { data, error } = await createServiceClient().from('subscriptions').select('user_id').eq('internal', true).limit(1000);
  if (error) throw error;
  return new Set((data ?? []).map((r) => r.user_id));
}
