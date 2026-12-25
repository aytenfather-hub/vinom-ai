'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { api, ApiClientError, qs } from './client';
import type {
  AuditEntry, Coupon, FeatureFlag, Generation, Invoice, LedgerEntry, Plan, PlanId, Profile, Report, Subscription, SupportTicket, Wallet,
} from '@/lib/types';

/** Admin area data hooks. All endpoints are /api/admin/* (server enforces role=admin). */

export type Person = { displayName: string; username: string; avatarSeed: string };
export type AdminUserRow = {
  id: string; email: string; role: 'user' | 'admin'; status: 'active' | 'suspended' | 'banned'; createdAt: string; lastSeenAt: string; demo?: boolean;
  planId: PlanId; balance: number;
} & Person;
export type AdminGeneration = Generation & { kind: 'image' | 'video' | 'audio'; providerUsd: number; author: Person };
export type Paged<T> = { items: T[]; total: number; page: number; pageSize: number };

export interface DashboardData {
  days: number;
  kpis: { revenue: number; providerCost: number; grossMargin: number; newUsers7d: number; totalUsers: number; todayGenerations: number; failureRate: number; generations: number; openTickets: number; pendingReports: number };
  series: { date: string; revenue: number; cost: number; gens: number; failed: number }[];
  topModels: { model: string; name: string; count: number; credits: number }[];
  kinds: { kind: 'image' | 'video' | 'audio'; count: number }[];
  recentAudit: (AuditEntry & { actor: string })[];
}
export interface UserDetail {
  user: AdminUserRow; emailVerified: boolean; twoFactorEnabled: boolean; identities: string[];
  profile: Profile | null; wallet: Wallet | null; subscription: Subscription | null; plan: Plan;
  ledger: LedgerEntry[]; generations: AdminGeneration[]; generationCount: number; invoices: Invoice[];
  tickets: { id: string; subject: string; status: SupportTicket['status']; createdAt: string }[]; audit: AuditEntry[];
}
export type AdminModel = {
  slug: string; name: string; kind: 'image' | 'video' | 'audio'; provider: string; unit: string; perUnit: number; providerUsdPerUnit: number;
  defaultPerUnit: number; margin: number; enabled: boolean; comingSoon: boolean; tags: string[]; order: number; overridden: boolean;
  /** real mode only */
  res?: Record<string, { perUnit: number; providerUsdPerUnit: number }> | null;
  routes?: { provider: string; model: string; priority: number; enabled: boolean }[];
};
export type ProviderHealth = {
  id: string; name: string; enabled: boolean; coolingDown: boolean; unavailableUntil: string | null;
  lastError: string | null; lastErrorAt: string | null; spentUsd: number; calls: number;
  /** owner's pause switch providers.<id>_paused */
  paused?: boolean;
  /** balance state (fal: its billing API; Replicate: throttle/402 signals; any: a job refused for credit) */
  balance?: { state: 'ok' | 'low' | 'empty' | 'unknown'; amount: number | null; currency: string | null; source: string; since: string; checkedAt: string } | null;
  balanceError?: string | null;
};
export type AdminModelsData = {
  items: AdminModel[]; creditUsd: number; real?: boolean;
  providers?: ProviderHealth[]; spend?: { day: string; usd: number; capUsd: number; alertPct: number };
  quota?: { elevenlabs: ElevenQuotaView | null };
};
/** ElevenLabs monthly credits (Starter 30,000), read free from their API. */
export type ElevenQuotaView = {
  used: number | null; limit: number | null; remaining: number | null; pct: number | null; resetAt: string | null;
  tier: string | null; checkedAt: string | null; error: string | null; paused: boolean; alertPct: number;
};
export type AdminPreset = {
  id: string; category: string; kind: 'video' | 'image'; seed: string; popularity: number; isNew: boolean; name: { en: string; ar: string };
  enabled: boolean; featured: boolean; overridden: boolean;
};
/** `target` = the reported account (owner of the item, or the reported profile). */
export type ModerationReport = Report & { reporter: string | null; generation: AdminGeneration | null; authorStatus: string | null; target?: { id: string; displayName: string; username: string } | null };
export type FlaggedItem = AdminGeneration & { matched: string };
/** One item the content filter refused (admin → Moderation → Blocked). */
export type AutoBlock = { id: string; at: string; point: string; category: string; by: string; excerpt: string | null; ref: string | null; user: { id: string; displayName: string; username: string } | null };
export type AdminInvoice = Invoice & { customer: Person; email: string };
export type DisputeStatus = 'needs_response' | 'under_review' | 'won' | 'lost';
export type AdminDispute = { invoiceId: string; status: DisputeStatus; reason: string; openedAt: string; updatedAt: string; invoice: (Invoice & { customer: Person }) | null };
export type ContentPost = { id: string; kind: 'blog' | 'changelog'; title: string; summary: string; titleAr: string; summaryAr: string; date: string; published: boolean; demo: true };
export type Banner = { id: string; title: string; href: string; seed: string; active: boolean };
export type Announcement = { id: string; text: string; active: boolean };
export type Staff = { id: string; name: string };
export type AdminTicket = SupportTicket & { customer: Person; email: string; assignee: string | null; assigneeName: string | null; lastAt: string };
export type AdminAudit = AuditEntry & { actor: Person };

type Params = Record<string, string | number | boolean | undefined | null>;

export const adminKey = (path: string, params: Params = {}) => ['admin', path, params] as const;

export function useAdmin<T>(path: string, params: Params = {}, opts: { enabled?: boolean; poll?: (data: T | undefined) => number | false } = {}) {
  const { poll, ...rest } = opts;
  return useQuery<T>({
    queryKey: adminKey(path, params),
    queryFn: () => api<T>(`/api/admin/${path}${qs(params)}`),
    placeholderData: keepPreviousData,
    staleTime: 5_000,
    refetchInterval: poll ? (q) => poll(q.state.data) : false,
    ...rest,
  });
}

/**
 * Admin mutation: calls /api/admin/<path>, shows a toast and refreshes every admin query (+ me/ledger,
 * since admin actions can change balances).
 */
export function useAdminAction<V = unknown, R = unknown>(build: (v: V) => { path: string; method?: 'POST' | 'PATCH' | 'PUT' | 'DELETE'; body?: unknown }, opts: { success?: string | ((r: R, v: V) => string | null); silent?: boolean } = {}) {
  const qc = useQueryClient();
  const t = useTranslations('admin');
  return useMutation<R, ApiClientError, V>({
    mutationFn: (v) => {
      const b = build(v);
      return api<R>(`/api/admin/${b.path}`, { method: b.method ?? 'POST', body: b.body });
    },
    onSuccess: (r, v) => {
      qc.invalidateQueries({ queryKey: ['admin'] });
      qc.invalidateQueries({ queryKey: ['me'] });
      qc.invalidateQueries({ queryKey: ['ledger'] });
      qc.invalidateQueries({ queryKey: ['catalog'] }); // flags and model switches show at once in this tab
      if (opts.silent) return;
      const msg = typeof opts.success === 'function' ? opts.success(r, v) : opts.success ?? t('common.saved');
      if (msg) toast.success(msg);
    },
    onError: (e) => {
      const key = `errors.${e.code}`;
      toast.error(t.has(key) ? t(key) : e.message || t('common.error'));
    },
  });
}

export type { Coupon, FeatureFlag, LedgerEntry, Plan };
