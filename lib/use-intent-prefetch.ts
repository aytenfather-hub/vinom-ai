'use client';
import * as React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from '@/i18n/navigation';
import { prefetchGenerations } from '@/lib/api/hooks';
import { posterOnly, netInfo } from '@/lib/showcase';

/** studios whose results list can be warmed with the page (same filters as their ResultsPanel) */
const LISTS: Record<string, { toolPrefix: string }> = { '/app/image': { toolPrefix: 'image.' }, '/app/video': { toolPrefix: 'video.' } };
const done = new Map<string, number>();

/**
 * Prefetch within limits: a page (and, for the studios, its results list) is fetched when the person shows intent —
 * pointer over the link, keyboard focus, or a finger down on it — at most once per 30 s per link, never on data saver.
 */
export function useIntentPrefetch() {
  const router = useRouter();
  const qc = useQueryClient();
  const warm = React.useCallback((href: string) => {
    const now = Date.now();
    if ((done.get(href) ?? 0) > now - 30_000 || posterOnly(netInfo())) return;
    done.set(href, now);
    router.prefetch(href, { kind: 'full' }); // the whole page (these are dynamic: the default stops at the shell)
    const list = LISTS[href];
    if (list) void prefetchGenerations(qc, { limit: 60, ...list });
  }, [router, qc]);
  // props for a link, plus `warm(href)` for a stronger signal (a menu that was just opened)
  return React.useMemo(() => Object.assign((href: string) => ({
    onPointerEnter: () => warm(href),
    onFocus: () => warm(href),
    onTouchStart: () => warm(href),
  }), { warm }), [warm]);
}
