'use client';
import * as React from 'react';
import { keepPreviousData, useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale } from 'next-intl';
import { api } from '@/lib/api/client';
import { useMe } from '@/lib/api/hooks';
import type { Quote } from '@/config/pricing';
import type { AdAnalysis, AdBrief, AdElements, AdExport, AdScene, ChatMsg, MProject, Promo, ScrapedProduct } from './types';

export const mk = {
  projects: ['mstudio', 'projects'] as const,
  project: (id: string) => ['mstudio', 'project', id] as const,
  promo: ['mstudio', 'promo'] as const,
};

export function useMProjects() {
  const locale = useLocale();
  return useQuery({ queryKey: mk.projects, queryFn: () => api<{ items: MProject[] }>(`/api/mstudio/projects?locale=${locale}`).then((r) => r.items) });
}

/** One project; polls every 1s while an export is rendering. */
export function useMProject(id: string) {
  const locale = useLocale();
  return useQuery({
    queryKey: mk.project(id),
    queryFn: () => api<{ project: MProject }>(`/api/mstudio/projects/${id}?locale=${locale}`).then((r) => r.project),
    refetchInterval: (q) => (q.state.data?.data.exports.some((e) => e.status !== 'done') ? 1000 : false),
  });
}

export function useCreateMProject() {
  const qc = useQueryClient();
  const locale = useLocale();
  return useMutation({
    mutationFn: (b: { name?: string; brief?: Partial<AdBrief> }) => api<{ project: MProject }>('/api/mstudio/projects', { body: { ...b, locale } }).then((r) => r.project),
    onSuccess: (p) => { qc.setQueryData(mk.project(p.id), p); qc.invalidateQueries({ queryKey: mk.projects }); qc.invalidateQueries({ queryKey: ['projects'] }); },
  });
}

export function usePatchMProject(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (b: { name?: string; brief?: Partial<AdBrief>; scenes?: AdScene[]; elements?: Partial<AdElements> }) =>
      api<{ project: MProject }>(`/api/mstudio/projects/${id}`, { method: 'PATCH', body: b }).then((r) => r.project),
    onMutate: (b) => {
      qc.setQueryData<MProject>(mk.project(id), (old) => old && ({
        ...old, name: b.name ?? old.name,
        data: { ...old.data, brief: { ...old.data.brief, ...b.brief }, scenes: b.scenes ?? old.data.scenes, elements: { ...old.data.elements, ...b.elements } },
      }));
    },
    onSuccess: (p) => { qc.setQueryData(mk.project(id), p); qc.invalidateQueries({ queryKey: mk.projects }); },
  });
}

export function useDeleteMProject() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api(`/api/mstudio/projects/${id}`, { method: 'DELETE' }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: mk.projects }); qc.invalidateQueries({ queryKey: ['projects'] }); },
  });
}

export function useDirectorChat(id: string) {
  const qc = useQueryClient();
  const locale = useLocale();
  return useMutation({
    mutationFn: (message: string) => api<{ project: MProject; reply: ChatMsg }>(`/api/mstudio/projects/${id}/chat`, { body: { message, locale } }),
    onSuccess: (r) => qc.setQueryData(mk.project(id), r.project),
  });
}

export function useCreateExport(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (b: Pick<AdExport, 'format' | 'resolution' | 'captions'>) => api<{ export: AdExport; project: MProject }>(`/api/mstudio/projects/${id}/exports`, { body: b }),
    onSuccess: (r) => qc.setQueryData(mk.project(id), r.project),
  });
}

export function useScrape() {
  const locale = useLocale();
  return useMutation({ mutationFn: (url: string) => api<{ product: ScrapedProduct }>('/api/mstudio/scrape', { body: { url, locale } }).then((r) => r.product) });
}
export function useAnalyze() {
  return useMutation({ mutationFn: (url: string) => api<{ analysis: AdAnalysis }>('/api/mstudio/analyze', { body: { url } }).then((r) => r.analysis) });
}
export function usePromo() {
  return useQuery({ queryKey: mk.promo, queryFn: () => api<{ promo: Promo }>('/api/mstudio/promo').then((r) => r.promo), staleTime: 300_000 });
}

/** Display-only "was" price for the promo. */
export const promoWas = (total: number | undefined, promo: Promo | undefined) =>
  total && promo?.active ? Math.ceil(total / (1 - promo.percentOff / 100)) : null;

function useDebounced<T>(v: T, ms = 250) {
  const [d, setD] = React.useState(v);
  React.useEffect(() => { const t = setTimeout(() => setD(v), ms); return () => clearTimeout(t); }, [v, ms]);
  return d;
}

/** Authoritative quote from POST /api/credits/quote (the browser never sends a cost; it only asks). */
export function useServerQuote(tool: string, params: Record<string, unknown>, enabled = true) {
  const key = useDebounced(JSON.stringify(params));
  return useQuery({
    queryKey: ['quote', tool, key],
    queryFn: () => api<Quote>('/api/credits/quote', { body: { tool, params: JSON.parse(key) } }),
    enabled,
    staleTime: 60_000,
    retry: false,
    placeholderData: keepPreviousData,
  });
}

/** Sum of server quotes for many parameter sets (identical sets are asked once). */
export function useServerQuoteSum(tool: string, list: Record<string, unknown>[]) {
  const keys = list.map((p) => JSON.stringify(p));
  const uniq = [...new Set(keys)];
  const results = useQueries({
    queries: uniq.map((k) => ({
      queryKey: ['quote', tool, k],
      queryFn: () => api<Quote>('/api/credits/quote', { body: { tool, params: JSON.parse(k) } }),
      staleTime: 60_000,
      retry: false,
    })),
  });
  const byKey = new Map(uniq.map((k, i) => [k, results[i]?.data?.total]));
  const loading = results.some((r) => r.isLoading);
  const error = results.find((r) => r.error)?.error ?? null;
  const total = keys.reduce((n, k) => n + (byKey.get(k) ?? 0), 0);
  return { total, loading, error, byKey };
}

/** False during SSR and hydration, true after mount (for UI that depends on client-only data such as the plan). */
export function useHydrated() {
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);
  return mounted;
}

/** Resolutions above the plan cap (shown with a lock). Empty until mounted so SSR and hydration match. */
export function useLockedResolutions(): ('1080p' | '4K')[] {
  const { data: me } = useMe();
  const mounted = useHydrated();
  if (!mounted || !me) return [];
  return me.plan.maxResolution === '4K' ? [] : me.plan.maxResolution === '1080p' ? ['4K'] : ['1080p', '4K'];
}
