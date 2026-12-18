'use client';

import { useInfiniteQuery, useMutation, type InfiniteData } from '@tanstack/react-query';
import { api, qs } from './client';
import type { ExploreItem } from '@/lib/types';
import { EXPLORE_PAGE_SIZE } from '@/components/community/constants';

/** Public explore feed filters (mirror GET /api/explore). */
export type ExploreFeedFilters = { kind?: 'image' | 'video' | 'audio'; model?: string; sort?: 'latest' | 'top'; q?: string };
export type ExplorePage = { items: ExploreItem[]; total: number };


/** Infinite explore feed ("Load more"). Key starts with 'explore' so useToggleLike invalidation refreshes it. */
export function useExploreFeed(f: ExploreFeedFilters, initial?: ExplorePage) {
  return useInfiniteQuery({
    queryKey: ['explore', 'feed', f],
    queryFn: ({ pageParam }) => api<ExplorePage>(`/api/explore${qs({ ...f, limit: EXPLORE_PAGE_SIZE, offset: pageParam })}`),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => {
      const loaded = pages.reduce((n, p) => n + p.items.length, 0);
      return loaded < last.total ? loaded : undefined;
    },
    initialData: initial ? ({ pages: [initial], pageParams: [0] } satisfies InfiniteData<ExplorePage, number>) : undefined,
    staleTime: 30_000,
  });
}

export interface CreatorApplication {
  name: string;
  email: string;
  handle: string;
  platform: string;
  audience: string;
  pitch: string;
}

export function useCreatorApply() {
  return useMutation({ mutationFn: (b: CreatorApplication) => api<{ id: string }>('/api/creators/apply', { body: b }) });
}
