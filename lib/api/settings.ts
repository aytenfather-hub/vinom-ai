'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, qs } from './client';
import { qk } from './hooks';
import type { Me, PaymentMethod, Preferences, Profile } from '@/lib/types';
import type {
  BillingData, BlockedUser, PublicApiKey, PublicSession, ReferralData, SettingsSummary, TeamData, TeamMember, UsageData,
} from '@/components/settings/types';
import type { BillingAddressForm, PreferencesPatch } from '@/components/settings/schemas';

/** Query keys for the settings area. */
export const sk = {
  summary: ['settings', 'summary'] as const,
  sessions: ['settings', 'sessions'] as const,
  billing: ['settings', 'billing'] as const,
  usage: (days: number) => ['settings', 'usage', days] as const,
  apiKeys: ['settings', 'api-keys'] as const,
  referrals: ['settings', 'referrals'] as const,
  blocked: ['settings', 'blocked'] as const,
  team: ['settings', 'team'] as const,
};

type SummaryRes = { settings: SettingsSummary };

export function useSettings() {
  return useQuery({ queryKey: sk.summary, queryFn: () => api<SummaryRes>('/api/settings').then((r) => r.settings) });
}

/** Writes a fresh settings summary into the cache (most mutations return one). */
function usePutSummary() {
  const qc = useQueryClient();
  return (s?: SettingsSummary) => { if (s) qc.setQueryData(sk.summary, s); };
}

export function useUsernameCheck(username: string, enabled: boolean) {
  return useQuery({
    queryKey: ['settings', 'username', username],
    queryFn: ({ signal }) => api<{ available: boolean; reason?: string; suggestion?: string; current?: boolean }>(`/api/settings/username${qs({ u: username })}`, { signal }),
    enabled: enabled && username.length > 0,
    staleTime: 30_000,
  });
}

export function useUpdateProfile() {
  const qc = useQueryClient();
  const put = usePutSummary();
  return useMutation({
    mutationFn: (b: Partial<Pick<Profile, 'displayName' | 'username' | 'bio' | 'links'>> & { publicProfile?: boolean; avatar?: string | null }) =>
      api<{ profile: Profile } & SummaryRes>('/api/settings/profile', { method: 'PATCH', body: b }),
    onSuccess: (r) => {
      qc.setQueryData<Me | null>(qk.me, (old) => (old ? { ...old, profile: r.profile } : old));
      put(r.settings);
      qc.invalidateQueries({ queryKey: qk.me });
    },
  });
}

export function useUpdatePreferences() {
  const qc = useQueryClient();
  const put = usePutSummary();
  return useMutation({
    mutationFn: (b: PreferencesPatch) => api<{ preferences: Preferences } & SummaryRes>('/api/settings/preferences', { method: 'PATCH', body: b }),
    onSuccess: (r) => {
      qc.setQueryData<Me | null>(qk.me, (old) => (old ? { ...old, preferences: r.preferences } : old));
      put(r.settings);
    },
  });
}

// ------------------------------------------------------------------ account
export function useAccountActions() {
  const qc = useQueryClient();
  const put = usePutSummary();
  const refreshMe = () => qc.invalidateQueries({ queryKey: qk.me });
  return {
    requestEmail: useMutation({ mutationFn: (email: string) => api<SummaryRes>('/api/settings/account/email', { body: { email } }), onSuccess: (r) => put(r.settings) }),
    cancelEmail: useMutation({ mutationFn: () => api<SummaryRes>('/api/settings/account/email', { method: 'DELETE' }), onSuccess: (r) => put(r.settings) }),
    confirmEmail: useMutation({ mutationFn: () => api<SummaryRes & { email: string }>('/api/settings/account/email/confirm', { method: 'POST' }), onSuccess: (r) => { put(r.settings); refreshMe(); } }),
    changePassword: useMutation({ mutationFn: (b: { current: string; next: string; confirm: string }) => api<SummaryRes>('/api/settings/account/password', { body: b }), onSuccess: (r) => put(r.settings) }),
    identity: useMutation({ mutationFn: (b: { provider: 'google' | 'apple'; connected: boolean }) => api<{ identities: string[] }>('/api/settings/account/identities', { body: b }), onSuccess: refreshMe }),
    deleteAccount: useMutation({ mutationFn: (confirm: string) => api('/api/settings/account/delete', { body: { confirm } }) }),
  };
}

// ------------------------------------------------------------------ security
export function useTwoFactor() {
  const qc = useQueryClient();
  const put = usePutSummary();
  return useMutation({
    mutationFn: (b: { action: 'setup' | 'verify' | 'disable' | 'regenerate'; code?: string }) =>
      api<{ secret?: string; uri?: string; recoveryCodes?: string[]; settings?: SettingsSummary }>('/api/settings/security/2fa', { body: b }),
    onSuccess: (r) => { put(r.settings); if (r.settings) qc.invalidateQueries({ queryKey: qk.me }); },
  });
}

export function useSessions() {
  return useQuery({ queryKey: sk.sessions, queryFn: () => api<{ items: PublicSession[] }>('/api/settings/security/sessions').then((r) => r.items) });
}
export function useSessionActions() {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: sk.sessions });
  return {
    revoke: useMutation({
      mutationFn: (id: string) => api(`/api/settings/security/sessions/${id}`, { method: 'DELETE' }),
      onMutate: (id) => qc.setQueryData<PublicSession[]>(sk.sessions, (old) => old?.filter((s) => s.id !== id)),
      onSettled: refresh,
    }),
    revokeOthers: useMutation({ mutationFn: () => api<{ removed: number }>('/api/settings/security/sessions', { method: 'DELETE' }), onSettled: refresh }),
  };
}

// ------------------------------------------------------------------ billing
/** Demo cards and invoices (the demo store). Off on the real site, where that endpoint answers `coming_soon`. */
export function useBilling(enabled = true) {
  return useQuery({ queryKey: sk.billing, queryFn: () => api<BillingData>('/api/settings/billing'), enabled });
}
export function useBillingActions() {
  const qc = useQueryClient();
  const put = usePutSummary();
  const refresh = () => qc.invalidateQueries({ queryKey: sk.billing });
  return {
    addCard: useMutation({
      mutationFn: (b: { brand: PaymentMethod['brand']; last4: string; expMonth: number; expYear: number; holder: string; makeDefault?: boolean }) =>
        api<{ paymentMethod: PaymentMethod }>('/api/settings/billing/payment-methods', { body: b }),
      onSuccess: refresh,
    }),
    setDefault: useMutation({
      mutationFn: (id: string) => api(`/api/settings/billing/payment-methods/${id}`, { method: 'PATCH', body: { isDefault: true } }),
      onMutate: (id) => qc.setQueryData<BillingData>(sk.billing, (old) => (old ? { ...old, paymentMethods: old.paymentMethods.map((p) => ({ ...p, isDefault: p.id === id })) } : old)),
      onSettled: refresh,
    }),
    removeCard: useMutation({ mutationFn: (id: string) => api(`/api/settings/billing/payment-methods/${id}`, { method: 'DELETE' }), onSettled: refresh }),
    saveAddress: useMutation({ mutationFn: (b: BillingAddressForm) => api<SummaryRes>('/api/settings/billing/address', { method: 'PUT', body: b }), onSuccess: (r) => put(r.settings) }),
    resume: useMutation({ mutationFn: () => api('/api/settings/billing/resume', { method: 'POST' }), onSuccess: () => qc.invalidateQueries({ queryKey: qk.me }) }),
  };
}

// ------------------------------------------------------------------ credits
export function useUsage(days = 30) {
  return useQuery({ queryKey: sk.usage(days), queryFn: () => api<UsageData>(`/api/settings/usage${qs({ days })}`) });
}

// ------------------------------------------------------------------ api keys
export function useApiKeys() {
  return useQuery({ queryKey: sk.apiKeys, queryFn: () => api<{ items: PublicApiKey[] }>('/api/settings/api-keys').then((r) => r.items) });
}
export function useApiKeyActions() {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: sk.apiKeys });
  return {
    create: useMutation({ mutationFn: (name: string) => api<{ key: PublicApiKey; secret: string }>('/api/settings/api-keys', { body: { name } }), onSuccess: refresh }),
    revoke: useMutation({ mutationFn: (id: string) => api(`/api/settings/api-keys/${id}`, { method: 'DELETE' }), onSettled: refresh }),
  };
}

// ------------------------------------------------------------------ referrals
export function useReferrals() {
  return useQuery({ queryKey: sk.referrals, queryFn: () => api<ReferralData>('/api/settings/referrals') });
}
export function useInviteReferral() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (email: string) => api('/api/settings/referrals', { body: { email } }), onSuccess: () => qc.invalidateQueries({ queryKey: sk.referrals }) });
}

// ------------------------------------------------------------------ privacy
export function usePrivacyActions() {
  const qc = useQueryClient();
  const put = usePutSummary();
  return {
    update: useMutation({ mutationFn: (b: { optOutTraining?: boolean; hideFromCommunity?: boolean }) => api<SummaryRes>('/api/settings/privacy', { method: 'PATCH', body: b }), onSuccess: (r) => put(r.settings) }),
    requestExport: useMutation({ mutationFn: () => api<SummaryRes>('/api/settings/privacy/export', { method: 'POST' }), onSuccess: (r) => put(r.settings) }),
    deleteGenerations: useMutation({
      mutationFn: () => api<{ deleted: number }>('/api/settings/privacy/delete-generations', { body: { confirm: 'DELETE' } }),
      onSuccess: () => { qc.invalidateQueries({ queryKey: ['generations'] }); qc.invalidateQueries({ queryKey: ['assets'] }); qc.invalidateQueries({ queryKey: ['explore'] }); },
    }),
  };
}
export function useBlocked(enabled = true) {
  return useQuery({ enabled, queryKey: sk.blocked, queryFn: () => api<{ items: BlockedUser[] }>('/api/settings/privacy/blocked').then((r) => r.items) });
}
export function useBlockActions() {
  const qc = useQueryClient();
  return {
    block: useMutation({ mutationFn: (username: string) => api<{ items: BlockedUser[] }>('/api/settings/privacy/blocked', { body: { username } }), onSuccess: (r) => qc.setQueryData(sk.blocked, r.items) }),
    unblock: useMutation({
      mutationFn: (userId: string) => api(`/api/settings/privacy/blocked/${encodeURIComponent(userId)}`, { method: 'DELETE' }),
      onMutate: (userId) => qc.setQueryData<BlockedUser[]>(sk.blocked, (old) => old?.filter((b) => b.userId !== userId)),
      onSettled: () => qc.invalidateQueries({ queryKey: sk.blocked }),
    }),
  };
}

// ------------------------------------------------------------------ team
export function useTeam() {
  return useQuery({ queryKey: sk.team, queryFn: () => api<TeamData>('/api/settings/team') });
}
export function useTeamActions() {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: sk.team });
  return {
    invite: useMutation({ mutationFn: (b: { email: string; role: TeamMember['role'] }) => api('/api/settings/team', { body: b }), onSuccess: refresh }),
    setRole: useMutation({ mutationFn: (b: { id: string; role: TeamMember['role'] }) => api(`/api/settings/team/${b.id}`, { method: 'PATCH', body: { role: b.role } }), onSettled: refresh }),
    remove: useMutation({ mutationFn: (id: string) => api(`/api/settings/team/${id}`, { method: 'DELETE' }), onSettled: refresh }),
  };
}
