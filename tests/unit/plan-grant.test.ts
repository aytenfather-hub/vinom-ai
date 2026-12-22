import { describe, expect, it } from 'vitest';
import { effectivePlanId, isGrantedPlan } from '@/lib/plan-grant';

/** An admin-given plan (no Stripe subscription) ends on its date; a Stripe plan keeps what Stripe says. */
describe('effectivePlanId', () => {
  const now = Date.parse('2026-12-22T17:00:00Z');
  it('keeps an admin grant until its end date, then Free', () => {
    const row = { plan_id: 'pro', stripe_subscription_id: null, current_period_end: '2027-01-17T23:48:40Z' };
    expect(isGrantedPlan(row)).toBe(true);
    expect(effectivePlanId(row, now)).toBe('pro');
    expect(effectivePlanId(row, Date.parse('2027-01-18T00:00:00Z'))).toBe('free');
  });
  it('never ends a plan paid through Stripe on its own (Stripe sends the change)', () => {
    const row = { plan_id: 'pro', stripe_subscription_id: 'sub_123', current_period_end: '2026-01-01T00:00:00Z' };
    expect(isGrantedPlan(row)).toBe(false);
    expect(effectivePlanId(row, now)).toBe('pro');
  });
  it('Free stays Free; no row is Free', () => {
    expect(effectivePlanId({ plan_id: 'free', stripe_subscription_id: null, current_period_end: '2126-12-18T00:00:00Z' }, now)).toBe('free');
    expect(isGrantedPlan({ plan_id: 'free' })).toBe(false);
    expect(effectivePlanId(null, now)).toBe('free');
  });
  it('an internal (owner) account keeps its plan for good, whatever the stored end date', () => {
    const row = { plan_id: 'business', stripe_subscription_id: null, current_period_end: '2026-01-01T00:00:00Z', internal: true };
    expect(isGrantedPlan(row)).toBe(false);
    expect(effectivePlanId(row, now)).toBe('business');
  });
});
