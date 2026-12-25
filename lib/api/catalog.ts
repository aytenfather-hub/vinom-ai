'use client';
import { useQuery } from '@tanstack/react-query';
import { api } from './client';
import type { PriceTable } from '@/config/price-table';

/** Live model switches + prices (/api/catalog). The server recomputes every charge; this only drives previews and pickers. */
export interface CatalogData {
  table: PriceTable;
  models: Record<string, { enabled: boolean; comingSoon: boolean; paused?: boolean; maintenance?: boolean }>;
  /** audio.paused: the voice provider's monthly credits ran out; audio models come back when they renew */
  notices?: { audio?: { paused: boolean; resetAt: string | null } };
  /** public on/off switches for new studio features (admin → Flags); everything new starts off */
  flags?: Record<string, boolean>;
  payments?: { open: boolean; test: boolean };
}

export function useCatalog() {
  return useQuery({ queryKey: ['catalog'], queryFn: () => api<CatalogData>('/api/catalog'), staleTime: 10_000, refetchInterval: 60_000 });
}

/** A model the user can pick right now (unknown while loading → the code catalog decides). */
export const modelAvailable = (c: CatalogData | undefined, slug: string, codeDefault: boolean) => (c ? c.models[slug]?.enabled === true : codeDefault);

/** Under maintenance (its provider is paused by the owner): shown with a badge, refused before any charge. */
export const modelMaintenance = (c: CatalogData | undefined, slug: string | undefined) => !!(c && slug && c.models[slug]?.maintenance);

/** All public flags (undefined while loading). */
export const useFlags = () => useCatalog().data?.flags;

/** A public feature flag (studio features). Off while loading and in demo. */
export function useFeature(key: string) {
  const c = useCatalog();
  return c.data?.flags?.[key] === true;
}

/**
 * Old model versions disappear from pickers once their newer version is on (the old row stays in the database,
 * and old generations keep their name). Unknown catalog (loading) → shown as the code says.
 */
export const modelHidden = (c: CatalogData | undefined, m: { slug: string; supersededBy?: string }) =>
  !!(c && m.supersededBy && c.models[m.slug]?.enabled !== true && c.models[m.supersededBy]?.enabled === true);
