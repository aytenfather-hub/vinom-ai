'use client';
import * as React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useMe } from '@/lib/api/hooks';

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
  const { data: me } = useMe();
  const uid = me?.user?.id;
  React.useEffect(() => {
    if (!uid) return;
    let cancelled = false;
    let cleanup: (() => void) | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const refresh = (keys: string[][]) => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => keys.forEach((k) => qc.invalidateQueries({ queryKey: k })), 250);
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
        .on('postgres_changes', { event: '*', schema: 'public', table: 'generations', filter: `user_id=eq.${uid}` }, () => refresh([['generations'], ['generation'], ['me'], ['assets']]))
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${uid}` }, () => refresh([['notifications'], ['me']]))
        .subscribe();
      cleanup = () => { sb.removeChannel(channel); };
      if (cancelled) cleanup();
    };
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
    const idle = w.requestIdleCallback ? w.requestIdleCallback(() => void start(), { timeout: 3000 }) : window.setTimeout(() => void start(), 1500);
    return () => {
      cancelled = true;
      if (w.cancelIdleCallback) w.cancelIdleCallback(idle); else clearTimeout(idle);
      if (timer) clearTimeout(timer);
      cleanup?.();
    };
  }, [qc, uid]);
  return null;
}
