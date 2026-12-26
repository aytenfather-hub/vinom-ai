import 'server-only';
import { createServiceClient } from '@/lib/supabase/admin';
import { flagMap, invalidateFlags } from './flags';
import { siteUrl } from '@/lib/env';
import { getPlan, plans } from '@/config/plans';
import type { Database } from '@/lib/supabase/types';
import type { PlanId, User } from '@/lib/types';
import { adminListGenerations, auditReal } from './gen/admin';

/**
 * Admin "Users" and "Feature flags" on real data. Service role on the server only; the route has already
 * checked admin + 2FA. Every change goes through a database function that checks the actor is an admin,
 * requires a written reason and writes admin_audit_log in the same transaction.
 */
type Actor = Pick<User, 'id'> & { impersonator?: string };
const actorId = (a: Actor) => a.impersonator ?? a.id;
const isPlanId = (v: unknown): v is PlanId => typeof v === 'string' && plans.some((p) => p.id === v);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Credits one admin may grant per UTC day. app_settings admin.grant_daily_cap; null → none on staging, 2000 in production. */
export async function grantDailyCap(): Promise<number | null> {
  const { data } = await createServiceClient().rpc('setting_numeric', { p_key: 'admin.grant_daily_cap' });
  const n = data === null || data === undefined ? NaN : Number(data);
  if (Number.isFinite(n) && n > 0) return Math.floor(n);
  return /(^|\.)vinomai\.com$/i.test(new URL(siteUrl()).hostname) ? 2000 : null;
}

export async function listUsers(sp: URLSearchParams) {
  const page = Math.max(1, Number(sp.get('page')) || 1);
  const pageSize = Math.min(100, Math.max(5, Number(sp.get('pageSize')) || 20));
  const { data, error } = await createServiceClient().rpc('admin_list_users', {
    p_q: (sp.get('q') ?? '').trim().replace(/[%_\\]/g, ' ').slice(0, 100),
    p_status: sp.get('status') ?? '',
    p_plan: sp.get('plan') ?? '',
    p_role: sp.get('role') ?? '',
    p_page: page,
    p_size: pageSize,
  });
  if (error) throw error;
  const rows = data ?? [];
  return {
    items: rows.map((r) => ({
      id: r.id, email: r.email, role: r.role, status: r.status === 'deleted' ? 'banned' : r.status,
      createdAt: r.created_at, lastSeenAt: r.last_sign_in_at ?? r.created_at,
      displayName: r.display_name || r.username, username: r.username, avatarSeed: r.username,
      planId: r.plan_id as PlanId, balance: r.balance,
    })),
    total: Number(rows[0]?.total ?? 0),
    page,
    pageSize,
  };
}

export async function userDetail(id: string) {
  if (!UUID.test(id)) return null;
  const sb = createServiceClient();
  const [auth, profile, wallet, sub, ledger, invoices, tickets, audit, gens] = await Promise.all([
    sb.auth.admin.getUserById(id),
    sb.from('profiles').select('*').eq('user_id', id).maybeSingle(),
    sb.from('wallets').select('*').eq('user_id', id).maybeSingle(),
    sb.from('subscriptions').select('*').eq('user_id', id).maybeSingle(),
    sb.from('credit_ledger').select('*').eq('user_id', id).order('created_at', { ascending: false }).limit(100),
    sb.from('invoices').select('*').eq('user_id', id).order('created_at', { ascending: false }).limit(50),
    sb.from('support_tickets').select('id, subject, status, created_at').eq('user_id', id).order('created_at', { ascending: false }).limit(50),
    sb.from('admin_audit_log').select('*').eq('target_id', id).order('created_at', { ascending: false }).limit(20),
    adminListGenerations(new URLSearchParams({ user: id, pageSize: '30' })),
  ]);
  const u = auth.data.user;
  const p = profile.data;
  if (!u || !p) return null;
  const planId = (sub.data?.plan_id ?? 'free') as PlanId;
  const factors = (u.factors ?? []).filter((f) => f.status === 'verified');
  return {
    user: {
      id, email: u.email ?? '', role: p.role, status: p.status === 'deleted' ? 'banned' : p.status,
      createdAt: u.created_at, lastSeenAt: u.last_sign_in_at ?? u.created_at,
      displayName: p.display_name || p.username, username: p.username, avatarSeed: p.username,
      planId, balance: wallet.data?.balance ?? 0,
    },
    emailVerified: !!u.email_confirmed_at,
    twoFactorEnabled: factors.length > 0,
    identities: (u.identities ?? []).map((i) => i.provider),
    profile: { userId: id, username: p.username, displayName: p.display_name, avatarSeed: p.username, bio: p.bio ?? '', links: [], interests: [], followers: 0, following: 0, likes: 0 },
    wallet: wallet.data ? { userId: id, balance: wallet.data.balance, held: wallet.data.held, lifetimeSpent: wallet.data.lifetime_spent } : null,
    subscription: sub.data
      ? { id: sub.data.id, userId: id, planId, interval: sub.data.interval, status: sub.data.status, currentPeriodEnd: sub.data.current_period_end ?? sub.data.created_at, cancelAtPeriodEnd: sub.data.cancel_at_period_end, createdAt: sub.data.created_at }
      : null,
    plan: getPlan(planId),
    ledger: (ledger.data ?? []).map((l) => ({ id: l.id, userId: l.user_id, kind: l.kind, amount: l.amount, balanceAfter: l.balance_after, status: l.status, description: l.description, ref: l.ref ?? undefined, createdAt: l.created_at })),
    generations: gens.items,
    generationCount: gens.total,
    invoices: (invoices.data ?? []).map((i) => ({ id: i.id, userId: id, number: i.number, amountUsd: Number(i.amount_usd), taxUsd: Number(i.tax_usd), status: i.status, description: i.description, createdAt: i.created_at })),
    tickets: (tickets.data ?? []).map((t) => ({ id: t.id, subject: t.subject, status: t.status, createdAt: t.created_at })),
    audit: (audit.data ?? []).map((a) => ({
      id: a.id, adminId: a.actor_id ?? '', action: a.action, target: a.target_id ?? '', createdAt: a.created_at,
      details: [a.reason, a.details && Object.keys(a.details as object).length ? JSON.stringify(a.details) : ''].filter(Boolean).join(' · '),
    })),
  };
}

export type GrantResult = { code: 'ok'; balance: number; grantedToday: number; cap: number | null } | { code: string; grantedToday?: number; cap: number | null };

export async function grantCredits(actor: Actor, userId: string, delta: number, reason: string): Promise<GrantResult> {
  if (!UUID.test(userId)) return { code: 'not_found', cap: null };
  const cap = await grantDailyCap();
  const { data, error } = await createServiceClient().rpc('admin_grant_credits', {
    p_actor: actorId(actor), p_user: userId, p_amount: delta, p_reason: reason, ...(cap !== null ? { p_cap: cap } : {}),
  });
  if (error) {
    if (/wallet_not_found/.test(error.message)) return { code: 'not_found', cap };
    throw error;
  }
  const r = data?.[0];
  if (r?.code === 'ok') return { code: 'ok', balance: r.balance, grantedToday: r.granted_today, cap };
  return { code: r?.code ?? 'error', grantedToday: r?.granted_today ?? undefined, cap };
}

export async function setPlan(actor: Actor, userId: string, planId: string, reason: string) {
  if (!UUID.test(userId)) return 'not_found';
  if (!isPlanId(planId)) return 'invalid_plan';
  const sb = createServiceClient();
  const { data, error } = await sb.rpc('admin_set_plan', { p_actor: actorId(actor), p_user: userId, p_plan: planId as Database['public']['Enums']['plan_id'], p_reason: reason });
  if (error) throw error;
  // admin_set_plan keeps greatest(old end, now + 30 days): from Free (stored as ending ~100 years ahead) that made a
  // 30-day grant permanent. A plan given here lasts 30 days from now; back on Free it is open-ended again.
  // Only for plans with no Stripe subscription: a paid plan keeps the dates Stripe sends.
  if (data !== 'unchanged') {
    const days = planId === 'free' ? 100 * 365 : 30;
    const { error: endErr } = await sb.from('subscriptions').update({ current_period_end: new Date(Date.now() + days * 864e5).toISOString() }).eq('user_id', userId).is('stripe_subscription_id', null);
    if (endErr) throw endErr;
  }
  return data as string;
}

export async function setStatus(actor: Actor, userId: string, status: 'active' | 'suspended' | 'banned', reason: string | undefined) {
  if (!UUID.test(userId)) return 'not_found';
  const { data, error } = await createServiceClient().rpc('admin_set_status', { p_actor: actorId(actor), p_user: userId, p_status: status, p_reason: reason ?? '' });
  if (error) throw error;
  return data as string;
}

// ---------------------------------------------------------------- feature flags
type FlagRow = Database['public']['Tables']['feature_flags']['Row'];
const toFlag = (f: FlagRow) => ({ key: f.key, description: f.description ?? '', enabled: f.enabled, rolloutPercent: f.rollout_pct, updatedAt: f.updated_at });

export async function listFlags() {
  const { data, error } = await createServiceClient().from('feature_flags').select('*').order('key');
  if (error) throw error;
  return (data ?? []).map(toFlag);
}

export async function createFlag(actor: Actor, f: { key: string; description: string; enabled: boolean; rolloutPercent: number }) {
  const { data, error } = await createServiceClient().from('feature_flags').insert({ key: f.key, description: f.description, enabled: f.enabled, rollout_pct: f.rolloutPercent }).select('*').maybeSingle();
  if (error) {
    if (error.code === '23505') return null;
    throw error;
  }
  await auditReal(actor, 'flag.create', 'flag', f.key, { enabled: f.enabled, rollout_pct: f.rolloutPercent });
  return toFlag(data as FlagRow);
}

export async function patchFlag(actor: Actor, key: string, d: { description?: string; enabled?: boolean; rolloutPercent?: number }) {
  const sb = createServiceClient();
  const { data: cur } = await sb.from('feature_flags').select('*').eq('key', key).maybeSingle();
  if (!cur) return null;
  const patch: Partial<FlagRow> = {};
  if (d.enabled !== undefined && d.enabled !== cur.enabled) patch.enabled = d.enabled;
  if (d.rolloutPercent !== undefined && d.rolloutPercent !== cur.rollout_pct) patch.rollout_pct = d.rolloutPercent;
  if (d.description !== undefined && d.description !== cur.description) patch.description = d.description;
  if (!Object.keys(patch).length) return toFlag(cur);
  const { data, error } = await sb.from('feature_flags').update(patch).eq('key', key).select('*').single();
  if (error) throw error;
  await auditReal(actor, 'flag.update', 'flag', key, { from: { enabled: cur.enabled, rollout_pct: cur.rollout_pct }, to: patch });
  invalidateFlags();
  return toFlag(data);
}

export async function deleteFlag(actor: Actor, key: string) {
  const { data, error } = await createServiceClient().from('feature_flags').delete().eq('key', key).select('key');
  if (error) throw error;
  if (!data?.length) return false;
  await auditReal(actor, 'flag.delete', 'flag', key, {});
  invalidateFlags();
  return true;
}

// ---------------------------------------------------------------- flag reads (shared cache: lib/server/flags.ts)
export { invalidateFlags } from './flags';

/**
 * Is a flag on for this user? Off when missing. enabled=true → on for everyone; otherwise on for
 * rollout_pct % of signed-in users (stable per user id).
 */
export async function flagOn(key: string, user?: { id: string; role?: string } | null): Promise<boolean> {
  const f = (await flagMap()).get(key);
  if (!f) return false;
  if (f.enabled) return true;
  if (!user) return false;
  if (f.users?.has(user.id)) return true;
  if (f.pct > 0) {
    let h = 0;
    for (const c of `${key}:${user.id}`) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    if (h % 100 < f.pct) return true;
  }
  return false;
}
