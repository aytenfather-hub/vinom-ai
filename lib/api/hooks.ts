'use client';

import * as React from 'react';
import { useMutation, useQuery, useQueryClient, type UseQueryOptions } from '@tanstack/react-query';
import { api, ApiClientError, qs } from './client';
import type { Asset, ExploreItem, Generation, LedgerEntry, Me, Notification } from '@/lib/types';
import { quote, applyPriceOverride, PricingError, type PriceOverride, type Quote } from '@/config/pricing';
import { useUi } from '@/lib/stores/ui';
import { useCatalog } from './catalog';
import { DemoModeContext } from '@/components/providers/providers';
import { holdCredits, insertGeneration } from './generation-cache';

/** Query keys — use these so invalidation stays consistent across features. */
export const qk = {
  me: ['me'] as const,
  ledger: (kind?: string) => ['ledger', kind ?? 'all'] as const,
  generations: (f: Record<string, unknown> = {}) => ['generations', f] as const,
  generation: (id: string) => ['generation', id] as const,
  assets: (f: Record<string, unknown> = {}) => ['assets', f] as const,
  notifications: ['notifications'] as const,
  explore: (f: Record<string, unknown> = {}) => ['explore', f] as const,
  exploreItem: (id: string) => ['explore-item', id] as const,
};

export function useMe(opts: Partial<UseQueryOptions<Me | null>> = {}) {
  return useQuery<Me | null>({
    queryKey: qk.me,
    queryFn: async () => {
      try {
        return await api<Me>('/api/me');
      } catch (e) {
        if (e instanceof ApiClientError && e.status === 401) return null;
        throw e;
      }
    },
    staleTime: 15_000,
    ...opts,
  });
}

export function useLedger(kind?: string) {
  return useQuery({ queryKey: qk.ledger(kind), queryFn: () => api<{ items: LedgerEntry[] }>(`/api/credits/ledger${qs({ kind })}`).then((r) => r.items) });
}

export type GenerationFilters = { kind?: string; tool?: string; toolPrefix?: string; status?: string; model?: string; favorite?: boolean; projectId?: string; q?: string; limit?: number };

const fetchGenerations = (filters: GenerationFilters) => api<{ items: Generation[]; total: number }>(`/api/generations${qs(filters)}`);

/** Warm a studio's results list before it opens (same key and fetcher as useGenerations; a fresh copy is kept). */
export function prefetchGenerations(qc: ReturnType<typeof useQueryClient>, filters: GenerationFilters) {
  return qc.prefetchQuery({ queryKey: qk.generations(filters), queryFn: () => fetchGenerations(filters), staleTime: 10_000 });
}

/** List generations; automatically polls every 1s while any item is queued/running. */
export function useGenerations(filters: GenerationFilters = {}) {
  const qc = useQueryClient();
  // real mode: Realtime pushes changes; the poll is a slower fallback (and nudges late provider webhooks)
  const every = React.useContext(DemoModeContext) ? 1000 : 3000;
  return useQuery({
    queryKey: qk.generations(filters),
    queryFn: () => fetchGenerations(filters),
    refetchInterval: (q) => {
      const items = q.state.data?.items ?? [];
      const active = items.some((g) => g.status === 'queued' || g.status === 'running');
      return active ? every : false;
    },
    select: (d) => d,
    meta: { qc },
  });
}

/** Local (instant) cost preview. The server recomputes on submit — this is display only. */
export function useCostPreview(tool: string, params: Record<string, unknown>): { quote: Quote | null; error: PricingError | null } {
  const me = useMe();
  const plan = me.data?.plan;
  const catalog = useCatalog();
  const ov = useQuery({
    queryKey: ['pricing-overrides'],
    queryFn: () => api<{ overrides: Record<string, PriceOverride> }>('/api/pricing/overrides'),
    staleTime: 60_000,
    retry: false,
  });
  try {
    const model = typeof params.model === 'string' ? params.model : undefined;
    if (model && catalog.data && catalog.data.models[model]?.enabled === false) throw new PricingError('unknown_model', 'Model is disabled');
    const o = model ? ov.data?.overrides[model] : undefined;
    if (o?.enabled === false) throw new PricingError('unknown_model', 'Model is disabled');
    const ctx = { planId: plan?.id ?? 'free', planMaxResolution: plan?.maxResolution ?? '720p', planBoostIncluded: plan?.boostSpeed ?? false } as const;
    // live prices (same table the server charges from); demo overrides only apply in the demo
    const q = applyPriceOverride(quote(tool, params, ctx, catalog.data?.table), model, catalog.data ? undefined : o);
    return { quote: q, error: null };
  } catch (e) {
    return { quote: null, error: e instanceof PricingError ? e : new PricingError('invalid_params', String(e)) };
  }
}

export interface CreateGenerationInput {
  tool: string;
  prompt?: string;
  negativePrompt?: string;
  params: Record<string, unknown>;
  inputs?: { kind: 'image' | 'video' | 'audio'; url: string; label?: string }[];
  projectId?: string;
}

/**
 * Submit a generation. Handles: insufficient credits → opens Top-up; locked resolution / concurrency → Upgrade.
 * NEVER pass a cost: the server rejects it.
 */
export function useCreateGeneration() {
  const qc = useQueryClient();
  const openModal = useUi((s) => s.openModal);
  return useMutation({
    mutationFn: (input: CreateGenerationInput) => api<{ generation: Generation }>('/api/generations', { body: input }).then((r) => r.generation),
    onSuccess: (gen) => {
      // the new job joins the cached lists it belongs to (no list is refetched whole) and the header balance
      // drops by the server's own cost at once; /api/me then confirms the real balance
      insertGeneration(qc, gen);
      holdCredits(qc, gen.cost);
      qc.invalidateQueries({ queryKey: qk.me });
      qc.invalidateQueries({ queryKey: ['ledger'] });
    },
    onError: (e) => {
      if (e instanceof ApiClientError) {
        if (e.code === 'insufficient_credits') openModal('topup', { needed: e.data?.needed, balance: e.data?.balance });
        else if (e.code === 'resolution_locked' || e.code === 'concurrency_limit') openModal('upgrade', { reason: e.code });
      }
    },
  });
}

export function useGenerationActions() {
  const qc = useQueryClient();
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['generations'] });
    qc.invalidateQueries({ queryKey: qk.me });
    qc.invalidateQueries({ queryKey: ['assets'] });
    qc.invalidateQueries({ queryKey: ['ledger'] });
  };
  const patchLocal = (id: string, patch: Partial<Generation>) =>
    qc.setQueriesData<{ items: Generation[]; total: number }>({ queryKey: ['generations'] }, (old) => (old ? { ...old, items: old.items.map((g) => (g.id === id ? { ...g, ...patch } : g)) } : old));
  return {
    favorite: useMutation({
      mutationFn: ({ id, favorite }: { id: string; favorite: boolean }) => api(`/api/generations/${id}`, { method: 'PATCH', body: { favorite } }),
      onMutate: ({ id, favorite }) => patchLocal(id, { favorite }),
      onSettled: refresh,
    }),
    publish: useMutation({
      mutationFn: ({ id, published }: { id: string; published: boolean }) => api(`/api/generations/${id}`, { method: 'PATCH', body: { published } }),
      onMutate: ({ id, published }) => patchLocal(id, { published }),
      onSettled: refresh,
    }),
    remove: useMutation({
      mutationFn: (id: string) => api(`/api/generations/${id}`, { method: 'DELETE' }),
      onMutate: (id) => qc.setQueriesData<{ items: Generation[]; total: number }>({ queryKey: ['generations'] }, (old) => (old ? { ...old, items: old.items.filter((g) => g.id !== id) } : old)),
      onSettled: refresh,
    }),
    cancel: useMutation({ mutationFn: (id: string) => api(`/api/generations/${id}/cancel`, { method: 'POST' }), onSettled: refresh }),
  };
}

export type EnhanceKind = 'image' | 'video' | 'audio' | 'music' | 'sfx';
export function useEnhancePrompt() {
  return useMutation({ mutationFn: (b: { prompt: string; kind: EnhanceKind; seconds?: number }) => api<{ prompt: string; suggest?: 'music' }>('/api/enhance', { body: b }) });
}

export function useNotifications() {
  return useQuery({ queryKey: qk.notifications, queryFn: () => api<{ items: Notification[] }>('/api/notifications').then((r) => r.items), refetchInterval: 20_000 });
}
export function useMarkNotificationsRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (b: { ids?: string[]; all?: boolean }) => api('/api/notifications', { method: 'PATCH', body: b }),
    onSettled: () => { qc.invalidateQueries({ queryKey: qk.notifications }); qc.invalidateQueries({ queryKey: qk.me }); },
  });
}

export type AssetFilters = { kind?: string; source?: string; folderId?: string; favorite?: boolean; trash?: boolean; q?: string; limit?: number };
export function useAssets(f: AssetFilters = {}) {
  return useQuery({ queryKey: qk.assets(f), queryFn: () => api<{ items: Asset[]; total: number }>(`/api/assets${qs(f)}`) });
}

/** Upload a File as an asset (demo: stored as data URL, ≤ 6 MB). Returns the asset. */
export function useUploadAsset() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (file: File) => {
      if (file.size > 6 * 1024 * 1024) throw new ApiClientError(413, 'file_too_large', 'File is larger than 6 MB');
      const kind = file.type.startsWith('video') ? 'video' : file.type.startsWith('audio') ? 'audio' : 'image';
      const dataUrl = await new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = rej; r.readAsDataURL(file); });
      let width: number | undefined, height: number | undefined, durationSec: number | undefined;
      if (kind === 'image') {
        const img = new Image();
        await new Promise((r) => { img.onload = r; img.onerror = r; img.src = dataUrl; });
        width = img.naturalWidth || undefined; height = img.naturalHeight || undefined;
      } else {
        const el = document.createElement(kind === 'video' ? 'video' : 'audio');
        await new Promise((r) => { el.onloadedmetadata = r; el.onerror = r; el.src = dataUrl; });
        durationSec = Number.isFinite(el.duration) ? +el.duration.toFixed(2) : undefined;
        if (el instanceof HTMLVideoElement) { width = el.videoWidth || undefined; height = el.videoHeight || undefined; }
      }
      return api<{ asset: Asset }>('/api/assets', { body: { name: file.name.slice(0, 160), kind, dataUrl, width, height, durationSec } }).then((r) => r.asset);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['assets'] }),
  });
}

export function useExplore(f: { kind?: string; model?: string; sort?: 'latest' | 'top'; q?: string; author?: string; following?: boolean; limit?: number } = {}) {
  return useQuery({ queryKey: qk.explore(f), queryFn: () => api<{ items: ExploreItem[]; total: number }>(`/api/explore${qs(f)}`) });
}
export function useToggleLike() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<{ liked: boolean }>(`/api/explore/${id}/like`, { method: 'POST' }),
    onSettled: () => qc.invalidateQueries({ queryKey: ['explore'] }),
  });
}

export function useTopUp() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (packId: string) => api<{ balance: number }>('/api/credits/topup', { body: { packId } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: qk.me }); qc.invalidateQueries({ queryKey: ['ledger'] }); },
  });
}
export function useSubscribe() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (b: { planId: string; interval: 'monthly' | 'yearly'; cancel?: boolean }) => api('/api/billing/subscribe', { body: b }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: qk.me }); qc.invalidateQueries({ queryKey: ['ledger'] }); },
  });
}
