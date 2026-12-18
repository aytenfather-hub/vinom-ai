import 'server-only';
import { getDb } from './db';
import { getPlan } from '@/config/plans';
import { maybeDailyGrant } from './credits';
import type { Me, User } from '@/lib/types';

/** The coupon admins chose to show in the header (active, not expired, not used up). */
export function activePromo() {
  const c = [...getDb().coupons.values()].find((x) => x.banner && x.active && (!x.expiresAt || Date.parse(x.expiresAt) > Date.now()) && (!x.maxRedemptions || x.redemptions < x.maxRedemptions));
  return c ? { code: c.code, percentOff: c.percentOff } : null;
}

export function buildMe(user: User & { impersonator?: string }): Me {
  const db = getDb();
  maybeDailyGrant(user.id);
  const sub = db.subscriptions.get(user.id)!;
  return {
    user: { ...user },
    profile: db.profiles.get(user.id)!,
    preferences: db.preferences.get(user.id)!,
    wallet: db.wallets.get(user.id)!,
    subscription: sub,
    plan: getPlan(sub.planId),
    unreadNotifications: db.notifications.filter((n) => n.userId === user.id && !n.read).length,
    activeJobs: [...db.generations.values()].filter((g) => g.userId === user.id && (g.status === 'queued' || g.status === 'running')).length,
    impersonatedBy: user.impersonator,
    promo: activePromo(),
  };
}
