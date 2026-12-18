import 'server-only';
import { getDb, newId, nowIso } from './db';
import { modelBase, toolBase, CREDIT_USD } from '@/config/pricing';
import { getPlan, plans } from '@/config/plans';
import { getModel, models } from '@/lib/catalog/models';
import { presets } from '@/lib/catalog/presets';
import type { AuditEntry, Generation, PlanId, User } from '@/lib/types';

/**
 * Admin area — server helpers (VINOM Phase 1).
 * Every admin mutation goes through `audit()` so it shows up in /admin/audit.
 */

export type Admin = User & { impersonator?: string };

/** Append an audit entry (newest first). `actor` is the admin performing the action. */
export function audit(actor: { id: string; impersonator?: string }, action: string, target: string, details?: string) {
  const entry: AuditEntry = { id: newId('aud'), adminId: actor.impersonator ?? actor.id, action, target, details: details?.slice(0, 500), createdAt: nowIso() };
  getDb().audit.unshift(entry);
  return entry;
}

// ------------------------------------------------------------------ extra admin-only state
// Tables that are not (yet) in the shared DB interface live here, keyed to the DB boot so a demo reset resets them too.
export type DisputeStatus = 'needs_response' | 'under_review' | 'won' | 'lost';
export interface Dispute { invoiceId: string; status: DisputeStatus; reason: string; openedAt: string; updatedAt: string }
export interface ContentPost { id: string; kind: 'blog' | 'changelog'; title: string; summary: string; date: string; published: boolean; demo: true }
interface Extra {
  bootedAt: number;
  disputes: Map<string, Dispute>;
  ticketAssignee: Map<string, string>;
  posts: ContentPost[];
}
const g = globalThis as unknown as { __vinomAdminExtra?: Extra };

export function extra(): Extra {
  const db = getDb();
  if (!g.__vinomAdminExtra || g.__vinomAdminExtra.bootedAt !== db.bootedAt) {
    const disputes = new Map<string, Dispute>();
    for (const inv of db.invoices) {
      if (inv.status === 'disputed') disputes.set(inv.id, { invoiceId: inv.id, status: 'needs_response', reason: 'Unrecognized charge', openedAt: inv.createdAt, updatedAt: inv.createdAt });
    }
    const day = (n: number) => new Date(db.bootedAt - n * 864e5).toISOString();
    g.__vinomAdminExtra = {
      bootedAt: db.bootedAt,
      disputes,
      ticketAssignee: new Map([['tkt_2', 'u_admin']]),
      posts: [
        { id: 'post_1', kind: 'blog', title: 'How to write prompts that move', summary: 'Camera language, lighting words and pacing for better video.', date: day(3), published: true, demo: true },
        { id: 'post_2', kind: 'blog', title: 'Arabic-first: building VINOM for the region', summary: 'Why RTL, Gulf voices and Arabic typography are first-class.', date: day(12), published: true, demo: true },
        { id: 'post_3', kind: 'blog', title: 'From product photo to ad in 60 seconds', summary: 'A walkthrough of Marketing Studio.', date: day(20), published: false, demo: true },
        { id: 'post_4', kind: 'changelog', title: 'Ember Motion 2 with native sound', summary: 'Generate video and matching audio in one pass.', date: day(1), published: true, demo: true },
        { id: 'post_5', kind: 'changelog', title: 'Motion Control', summary: 'Transfer movement from any clip to your character.', date: day(9), published: true, demo: true },
        { id: 'post_6', kind: 'changelog', title: 'Gulf Arabic voices in Voxa', summary: 'Five new natural voices.', date: day(16), published: true, demo: true },
      ],
    };
  }
  return g.__vinomAdminExtra;
}

// ------------------------------------------------------------------ helpers
export function profileName(userId: string) {
  const p = getDb().profiles.get(userId);
  return p ? { displayName: p.displayName, username: p.username, avatarSeed: p.avatarSeed } : { displayName: userId, username: userId, avatarSeed: userId };
}

/** Effective model pricing (static catalog + admin overrides). */
export function effectiveModel(slug: string) {
  const base = modelBase[slug];
  const m = getModel(slug);
  const ov = getDb().modelOverrides.get(slug) ?? {};
  const perUnit = ov.perUnit ?? base?.perUnit ?? 0;
  const providerUsdPerUnit = ov.providerUsdPerUnit ?? base?.providerUsdPerUnit ?? 0;
  const revenueUsd = perUnit * CREDIT_USD;
  const margin = revenueUsd > 0 ? (revenueUsd - providerUsdPerUnit) / revenueUsd : 0;
  return {
    slug,
    name: m?.name ?? slug,
    kind: m?.kind ?? 'image',
    provider: m?.provider ?? 'mock',
    unit: base?.unit ?? 'image',
    perUnit,
    providerUsdPerUnit,
    defaultPerUnit: base?.perUnit ?? 0,
    margin,
    enabled: ov.enabled ?? (m ? m.enabled && !m.comingSoon : true),
    comingSoon: !!m?.comingSoon,
    tags: ov.tags ?? (m?.tags as string[] | undefined) ?? [],
    order: ov.order ?? m?.order ?? 99,
    overridden: Object.keys(ov).length > 0,
  };
}
export const allModelSlugs = () => [...new Set([...models.map((m) => m.slug), ...Object.keys(modelBase)])];

/** Estimated provider cost of a generation (USD). cost ≈ perUnit × units × mult, so units × mult ≈ cost / perUnit. */
export function providerUsd(gen: Pick<Generation, 'model' | 'tool' | 'cost' | 'params'>) {
  const mb = modelBase[gen.model];
  if (mb && mb.perUnit) return (gen.cost / mb.perUnit) * mb.providerUsdPerUnit;
  const op = (gen.params as { tool?: string } | undefined)?.tool;
  const tb = toolBase[gen.tool] ?? (op ? toolBase[`edit.${op}`] : undefined);
  if (tb && tb.perUnit) return (gen.cost / tb.perUnit) * tb.providerUsdPerUnit;
  return gen.cost * 0.008;
}

/** Tool id of a generation. Some seeded rows have no `tool` (seed spreads `tool: undefined`) — infer it from the model. */
export function toolOf(g: Pick<Generation, 'tool' | 'model'>): string {
  if (g.tool) return g.tool;
  const k = getModel(g.model)?.kind;
  return k === 'video' ? 'video.create' : k === 'audio' ? 'audio.tts' : 'image.create';
}

export const kindOfGen = (g: Pick<Generation, 'tool' | 'outputs' | 'model'>): 'image' | 'video' | 'audio' => {
  const out = g.outputs?.[0]?.kind;
  if (out) return out;
  const tool = toolOf(g);
  return tool.startsWith('audio') ? 'audio' : tool.startsWith('video') || tool.startsWith('mstudio') || tool.startsWith('film') ? 'video' : 'image';
};

export function adminGeneration(gen: Generation) {
  const { externalId: _e, ...rest } = gen;
  return { ...rest, tool: toolOf(gen), outputs: gen.outputs ?? [], kind: kindOfGen(gen), providerUsd: +providerUsd(gen).toFixed(4), author: profileName(gen.userId) };
}

export function userRow(u: User) {
  const db = getDb();
  const sub = db.subscriptions.get(u.id);
  return {
    id: u.id, email: u.email, role: u.role, status: u.status, createdAt: u.createdAt, lastSeenAt: u.lastSeenAt, demo: u.demo,
    ...profileName(u.id),
    planId: (sub?.planId ?? 'free') as PlanId,
    balance: db.wallets.get(u.id)?.balance ?? 0,
  };
}

// ------------------------------------------------------------------ dashboard
export function dashboardStats(days: number) {
  const db = getDb();
  const now = Date.now();
  const since = now - days * 864e5;
  const dayKey = (iso: string) => iso.slice(0, 10);
  const series = new Map<string, { date: string; revenue: number; cost: number; gens: number; failed: number }>();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now - i * 864e5).toISOString().slice(0, 10);
    series.set(d, { date: d, revenue: 0, cost: 0, gens: 0, failed: 0 });
  }
  let revenue = 0, refunds = 0;
  for (const inv of db.invoices) {
    const t = Date.parse(inv.createdAt);
    if (t < since) continue;
    if (inv.status === 'paid' || inv.status === 'disputed') revenue += inv.amountUsd;
    if (inv.status === 'refunded') refunds += inv.amountUsd;
    const s = series.get(dayKey(inv.createdAt));
    if (s && inv.status !== 'refunded') s.revenue += inv.amountUsd;
  }
  let cost = 0, total = 0, failed = 0, today = 0;
  const todayKey = new Date(now).toISOString().slice(0, 10);
  const byModel = new Map<string, { model: string; count: number; credits: number }>();
  const byKind = { image: 0, video: 0, audio: 0 } as Record<'image' | 'video' | 'audio', number>;
  for (const gen of db.generations.values()) {
    const t = Date.parse(gen.createdAt);
    if (gen.createdAt.slice(0, 10) === todayKey) today++;
    if (t < since) continue;
    total++;
    if (gen.status === 'failed') failed++;
    const pu = gen.status === 'succeeded' ? providerUsd(gen) : 0;
    cost += pu;
    const s = series.get(dayKey(gen.createdAt));
    if (s) { s.gens++; s.cost += pu; if (gen.status === 'failed') s.failed++; }
    const m = byModel.get(gen.model) ?? { model: gen.model, count: 0, credits: 0 };
    m.count++; m.credits += gen.status === 'succeeded' ? gen.cost : 0;
    byModel.set(gen.model, m);
    byKind[kindOfGen(gen)]++;
  }
  const newUsers7d = [...db.users.values()].filter((u) => Date.parse(u.createdAt) > now - 7 * 864e5).length;
  const net = revenue - refunds;
  return {
    days,
    kpis: {
      revenue: +net.toFixed(2),
      providerCost: +cost.toFixed(2),
      grossMargin: net > 0 ? (net - cost) / net : 0,
      newUsers7d,
      totalUsers: db.users.size,
      todayGenerations: today,
      failureRate: total ? failed / total : 0,
      generations: total,
      openTickets: [...db.tickets.values()].filter((t) => t.status !== 'closed').length,
      pendingReports: [...db.reports.values()].filter((r) => r.status === 'pending').length,
    },
    series: [...series.values()].map((s) => ({ ...s, revenue: +s.revenue.toFixed(2), cost: +s.cost.toFixed(2) })),
    topModels: [...byModel.values()].sort((a, b) => b.count - a.count).slice(0, 6).map((m) => ({ ...m, name: getModel(m.model)?.name ?? m.model })),
    kinds: (Object.keys(byKind) as (keyof typeof byKind)[]).map((k) => ({ kind: k, count: byKind[k] })),
    recentAudit: db.audit.slice(0, 6).map((a) => ({ ...a, actor: profileName(a.adminId).displayName })),
  };
}

// ------------------------------------------------------------------ presets
export function effectivePreset(id: string) {
  const p = presets.find((x) => x.id === id)!;
  const ov = (getDb().presetOverrides.get(id) ?? {}) as { enabled?: boolean; featured?: boolean; nameEn?: string; nameAr?: string };
  return {
    id: p.id, category: p.category, kind: p.kind, seed: p.seed, popularity: p.popularity, isNew: p.isNew,
    name: { en: ov.nameEn || p.name.en, ar: ov.nameAr || p.name.ar },
    enabled: ov.enabled ?? true,
    featured: ov.featured ?? false,
    overridden: Object.keys(ov).length > 0,
  };
}

export const planList = () => {
  const db = getDb();
  const counts = new Map<string, number>();
  for (const s of db.subscriptions.values()) counts.set(s.planId, (counts.get(s.planId) ?? 0) + 1);
  return plans.map((p) => ({ ...p, subscribers: counts.get(p.id) ?? 0 }));
};

/** Support staff who can be assigned tickets: every admin + two mock agents (demo). */
export function staffList() {
  const db = getDb();
  const admins = [...db.users.values()].filter((u) => u.role === 'admin').map((u) => ({ id: u.id, name: profileName(u.id).displayName }));
  return [...admins, { id: 'staff_noor', name: 'Noor (Support)' }, { id: 'staff_hamad', name: 'Hamad (Billing)' }];
}

export function ticketRow(id: string) {
  const db = getDb();
  const t = db.tickets.get(id)!;
  const assignee = extra().ticketAssignee.get(id) ?? null;
  return { ...t, customer: profileName(t.userId), email: db.users.get(t.userId)?.email ?? '', assignee, assigneeName: assignee ? staffList().find((s) => s.id === assignee)?.name ?? assignee : null, lastAt: t.messages.at(-1)?.at ?? t.createdAt };
}

export const isPlanId = (v: unknown): v is PlanId => typeof v === 'string' && plans.some((p) => p.id === v);
export { getPlan };
