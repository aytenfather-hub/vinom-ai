'use client';
import * as React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useMe } from '@/lib/api/hooks';
import { api } from '@/lib/api/client';
import { insertGeneration, patchGeneration } from '@/lib/api/generation-cache';
import type { Generation } from '@/lib/types';
import { authEpoch, clearPrivateCaches } from '@/lib/sign-out';
import { announceGenerationSucceeded } from '@/components/reviews/review-prompt';

/**
 * Real mode: Supabase Realtime pushes changes to the signed-in user's own generations and notifications
 * (Row Level Security decides what each user can receive), and the matching queries refresh at once —
 * results appear without waiting for the next poll. Polling stays as the fallback.
 *
 * Weight: the Supabase client (with its Realtime and PostgREST code) is ~400 KB of JS, so it is never in a
 * page's first load. It is fetched only once /api/me says someone is signed in, after the browser is idle.
 */
export function RealtimeBridge() {
  const qc = useQueryClient();
  const { data: me, isFetched } = useMe();
  const uid = me?.user?.id;
  // a different person (or nobody) after someone was signed in — expired session, another account in this tab:
  // nothing kept for the last user survives (data cache, tabs/filters, scroll, private media copies)
  const lastUid = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (!isFetched) return;
    const now = uid ?? null;
    if (lastUid.current && lastUid.current !== now) {
      void clearPrivateCaches().then(() => qc.resetQueries({ predicate: (q) => q.queryKey[0] !== 'me' }));
    }
    lastUid.current = now;
  }, [uid, isFetched, qc]);
  // back/forward cache: an open socket keeps a page out of it, so the channel closes on pagehide and a new one
  // opens when the page comes back. A page restored after a sign-out (here or in another tab) is reloaded,
  // never shown with the last person's data.
  const [epoch, setEpoch] = React.useState(0);
  React.useEffect(() => {
    const seen = authEpoch();
    const onShow = (e: PageTransitionEvent) => {
      if (!e.persisted) return;
      if (authEpoch() !== seen) { window.location.reload(); return; }
      setEpoch((n) => n + 1);
      void qc.invalidateQueries({ queryKey: ['me'] });
      void qc.invalidateQueries({ queryKey: ['generations'] });
    };
    window.addEventListener('pageshow', onShow);
    return () => window.removeEventListener('pageshow', onShow);
  }, [qc]);
  React.useEffect(() => {
    if (!uid) return;
    let cancelled = false;
    let cleanup: (() => void) | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    // events within 250 ms are batched; every key asked for in that window is refreshed once
    const pending = new Map<string, string[]>();
    const refresh = (keys: string[][]) => {
      for (const k of keys) pending.set(k.join('\u0000'), k);
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => { const ks = [...pending.values()]; pending.clear(); ks.forEach((k) => qc.invalidateQueries({ queryKey: k })); }, 250);
    };
    const start = async () => {
      const { getBrowserClient } = await import('@/lib/supabase/browser');
      const sb = getBrowserClient();
      if (!sb || cancelled) return;
      const { data } = await sb.auth.getSession();
      // the browser session must belong to the same user /api/me reported, or nothing is subscribed
      if (cancelled || data.session?.user.id !== uid) return;
      const channel = sb
        .channel(`user:${uid}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'generations', filter: `user_id=eq.${uid}` }, (payload) => {
          // one generation changed: fetch just that one and patch it into the cached lists (no whole-list refetch)
          const id = (payload.new as { id?: string } | null)?.id ?? (payload.old as { id?: string } | null)?.id;
          if (!id || payload.eventType === 'DELETE') { refresh([['generations'], ['me'], ['assets']]); return; }
          api<{ generation: Generation }>(`/api/generations/${id}`)
            .then(({ generation }) => {
              if (payload.eventType === 'INSERT') insertGeneration(qc, generation); else patchGeneration(qc, generation);
              // just finished (not an old one edited later): the review window may follow
              if (generation.status === 'succeeded' && generation.finishedAt && Date.now() - Date.parse(generation.finishedAt) < 120_000) announceGenerationSucceeded(generation.id);
              refresh([['me'], ['assets']]);
            })
            .catch(() => refresh([['generations'], ['me'], ['assets']]));
        })
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${uid}` }, () => refresh([['notifications'], ['me']]))
        .subscribe();
      cleanup = () => { cleanup = null; void sb.removeChannel(channel); };
      if (cancelled) cleanup();
    };
    const onHide = () => cleanup?.();
    window.addEventListener('pagehide', onHide);
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
    const idle = w.requestIdleCallback ? w.requestIdleCallback(() => void start(), { timeout: 3000 }) : window.setTimeout(() => void start(), 1500);
    return () => {
      cancelled = true;
      if (w.cancelIdleCallback) w.cancelIdleCallback(idle); else clearTimeout(idle);
      if (timer) clearTimeout(timer);
      window.removeEventListener('pagehide', onHide);
      cleanup?.();
    };
  }, [qc, uid, epoch]);
  return null;
}
