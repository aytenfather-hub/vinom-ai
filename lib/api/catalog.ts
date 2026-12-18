'use client';
import { useQuery } from '@tanstack/react-query';
import { api } from './client';
import type { PriceTable } from '@/config/price-table';

/** Live model switches + prices (/api/catalog). The server recomputes every charge; this only drives previews and pickers. */
export interface CatalogData {
  table: PriceTable;
  models: Record<string, { enabled: boolean; comingSoon: boolean; paused?: boolean }>;
  /** audio.paused: the voice provider's monthly credits ran out; audio models come back when they renew */
  notices?: { audio?: { paused: boolean; resetAt: string | null } };
}

export function useCatalog() {
  return useQuery({ queryKey: ['catalog'], queryFn: () => api<CatalogData>('/api/catalog'), staleTime: 30_000 });
}

/** A model the user can pick right now (unknown while loading → the code catalog decides). */
export const modelAvailable = (c: CatalogData | undefined, slug: string, codeDefault: boolean) => (c ? c.models[slug]?.enabled === true : codeDefault);
