import 'server-only';
import { getDb } from './db';
import { getPlan } from '@/config/plans';
import { maybeDailyGrant } from './credits';
import type { Me, User } from '@/lib/types';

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
  };
}
