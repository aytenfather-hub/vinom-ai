import 'server-only';
import { getDb, newId, nowIso } from './db';
import { quote, applyPriceOverride, PricingError, type Quote } from '@/config/pricing';
import { getPlan } from '@/config/plans';
import type { LedgerEntry, LedgerKind } from '@/lib/types';

/**
 * Credits engine (server only).
 *
 * Atomicity: every mutating function below is fully SYNCHRONOUS — there is no `await` between reading the
 * wallet and writing it, so in the single-threaded Node runtime no other request can interleave (the
 * equivalent of a row lock). Phase 2 maps each function to a Postgres function in docs/schema.sql that does
 * `UPDATE wallets SET balance = balance - $amt WHERE user_id = $uid AND balance >= $amt RETURNING balance`
 * inside a transaction (reserve_credits / capture_credits / release_credits / grant_credits).
 */

export class CreditError extends Error {
  constructor(public code: 'insufficient_credits' | 'hold_not_found' | 'invalid_amount', message: string, public needed?: number, public balance?: number) {
    super(message);
  }
}

export function planCtx(userId: string) {
  const db = getDb();
  const sub = db.subscriptions.get(userId);
  const plan = getPlan(sub?.planId ?? 'free');
  return { planId: plan.id, planMaxResolution: plan.maxResolution, planBoostIncluded: plan.boostSpeed };
}

/** Authoritative server-side quote. Applies admin model-price overrides. */
export function serverQuote(userId: string, tool: string, params: unknown): Quote {
  const q = quote(tool, params, planCtx(userId));
  const model = (params as { model?: string } | null)?.model;
  const ov = model ? getDb().modelOverrides.get(model) : undefined;
  if (model && ov?.enabled === false) throw new PricingError('unknown_model', 'Model is disabled');
  return applyPriceOverride(q, model, ov);
}

function pushLedger(e: Omit<LedgerEntry, 'id' | 'createdAt'>) {
  const entry: LedgerEntry = { id: newId('led'), createdAt: nowIso(), ...e };
  getDb().ledger.push(entry);
  return entry;
}

/** Reserve credits for a job. Throws CreditError('insufficient_credits'). */
export function reserve(userId: string, amount: number, generationId: string, description: string) {
  if (!Number.isInteger(amount) || amount <= 0) throw new CreditError('invalid_amount', 'Invalid amount');
  const db = getDb();
  const w = db.wallets.get(userId);
  if (!w || w.balance < amount) throw new CreditError('insufficient_credits', 'Not enough credits', amount, w?.balance ?? 0);
  // ---- critical section (sync) ----
  w.balance -= amount;
  w.held += amount;
  const hold = { id: newId('hold'), userId, generationId, amount, status: 'held' as const, createdAt: nowIso() };
  db.holds.set(hold.id, hold);
  pushLedger({ userId, kind: 'spend', amount: -amount, balanceAfter: w.balance, status: 'pending', description, ref: generationId });
  return hold;
}

/** Job succeeded: the reserved amount is finally spent. Idempotent. */
export function capture(generationId: string) {
  const db = getDb();
  const hold = [...db.holds.values()].find((h) => h.generationId === generationId && h.status === 'held');
  if (!hold) return null;
  const w = db.wallets.get(hold.userId)!;
  hold.status = 'captured';
  hold.settledAt = nowIso();
  w.held -= hold.amount;
  w.lifetimeSpent += hold.amount;
  const line = db.ledger.find((l) => l.ref === generationId && l.kind === 'spend' && l.status === 'pending');
  if (line) line.status = 'settled';
  return hold;
}

/** Job failed/canceled: give the credits back and log a "Refunded" line. Idempotent. */
export function release(generationId: string, reason: string) {
  const db = getDb();
  const hold = [...db.holds.values()].find((h) => h.generationId === generationId && h.status === 'held');
  if (!hold) return null;
  const w = db.wallets.get(hold.userId)!;
  w.balance += hold.amount;
  w.held -= hold.amount;
  hold.status = 'released';
  hold.settledAt = nowIso();
  const line = db.ledger.find((l) => l.ref === generationId && l.kind === 'spend' && l.status === 'pending');
  if (line) line.status = 'reversed';
  pushLedger({ userId: hold.userId, kind: 'refund', amount: hold.amount, balanceAfter: w.balance, status: 'settled', description: `Refunded · ${reason}`, ref: generationId });
  return hold;
}

/** Add credits (purchase, subscription, referral, bonus, daily grant) or admin adjust (may be negative). */
export function grant(userId: string, amount: number, kind: Exclude<LedgerKind, 'spend' | 'refund'>, description: string, ref?: string) {
  if (!Number.isInteger(amount) || amount === 0) throw new CreditError('invalid_amount', 'Invalid amount');
  const db = getDb();
  const w = db.wallets.get(userId);
  if (!w) throw new CreditError('invalid_amount', 'No wallet');
  if (kind !== 'admin_adjust' && amount < 0) throw new CreditError('invalid_amount', 'Only admins can deduct');
  w.balance = Math.max(0, w.balance + amount);
  return pushLedger({ userId, kind, amount, balanceAfter: w.balance, status: 'settled', description, ref });
}

/** Admin manual refund of a (succeeded) generation → ledger kind 'refund'. Idempotent per generation. */
export function adminRefund(userId: string, amount: number, generationId: string, description: string) {
  if (!Number.isInteger(amount) || amount <= 0) throw new CreditError('invalid_amount', 'Invalid amount');
  const db = getDb();
  const existing = db.ledger.find((l) => l.ref === generationId && l.kind === 'refund' && l.userId === userId);
  if (existing) return { entry: existing, duplicate: true as const };
  const w = db.wallets.get(userId);
  if (!w) throw new CreditError('invalid_amount', 'No wallet');
  w.balance += amount;
  return { entry: pushLedger({ userId, kind: 'refund', amount, balanceAfter: w.balance, status: 'settled', description, ref: generationId }), duplicate: false as const };
}

/**
 * Free credits in demo mode (called on /api/me), the same rule as the database: the one-time free trial
 * (config/plans trialCredits, expires after trialDays, never renews) or, for a plan with daily credits, those.
 */
export function maybeDailyGrant(userId: string) {
  const db = getDb();
  const sub = db.subscriptions.get(userId);
  const plan = getPlan(sub?.planId ?? 'free');
  if (plan.trialCredits) return maybeTrialGrant(userId, plan.trialCredits, plan.trialDays ?? 30);
  if (!plan.dailyFreeCredits) return;
  const w = db.wallets.get(userId);
  if (!w) return;
  const today = new Date().toISOString().slice(0, 10);
  if (w.lastDailyGrant === today) return;
  w.lastDailyGrant = today;
  const lastGrant = db.ledger.filter((l) => l.userId === userId && l.kind === 'daily_grant').at(-1);
  if (lastGrant?.createdAt.slice(0, 10) === today) return;
  grant(userId, plan.dailyFreeCredits, 'daily_grant', 'Daily free credits');
}

/** Demo mode: the free trial, once per account (a welcome gift already received counts), and its expiry. */
function maybeTrialGrant(userId: string, amount: number, days: number) {
  const db = getDb();
  const w = db.wallets.get(userId);
  if (!w) return;
  const ref = `trial:${userId}`;
  const had = db.ledger.some((l) => l.userId === userId && (l.ref === ref || l.ref === `welcome:${userId}`));
  if (!had) {
    w.balance += amount;
    w.trialBalance = amount;
    w.trialExpiresAt = new Date(Date.now() + days * 864e5).toISOString();
    pushLedger({ userId, kind: 'bonus', amount, balanceAfter: w.balance, status: 'settled', description: `Free trial credits · expire ${w.trialExpiresAt.slice(0, 10)}`, ref });
    return;
  }
  if (!w.trialBalance) return;
  // spending in demo mode doesn't track the trial share: what is left is never more than the balance
  w.trialBalance = Math.min(w.trialBalance, w.balance);
  if (w.trialExpiresAt && Date.parse(w.trialExpiresAt) <= Date.now()) {
    const take = w.trialBalance;
    w.balance -= take;
    w.trialBalance = 0;
    if (take > 0) pushLedger({ userId, kind: 'admin_adjust', amount: -take, balanceAfter: w.balance, status: 'settled', description: 'Free trial credits expired', ref: `trial_expired:${userId}` });
  }
}
