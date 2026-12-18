'use client';
import * as React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { getBrowserClient } from '@/lib/supabase/browser';

/**
 * Real mode: Supabase Realtime pushes changes to the signed-in user's own generations and notifications
 * (Row Level Security decides what each user can receive), and the matching queries refresh at once —
 * results appear without waiting for the next poll. Polling stays as the fallback.
 */
export function RealtimeBridge() {
  const qc = useQueryClient();
  React.useEffect(() => {
    const sb = getBrowserClient();
    if (!sb) return;
    let channel: ReturnType<typeof sb.channel> | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;
    const refresh = (keys: string[][]) => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => keys.forEach((k) => qc.invalidateQueries({ queryKey: k })), 250);
    };
    sb.auth.getSession().then(({ data }) => {
      const uid = data.session?.user.id;
      if (!uid || cancelled) return;
      channel = sb
        .channel(`user:${uid}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'generations', filter: `user_id=eq.${uid}` }, () => refresh([['generations'], ['generation'], ['me'], ['assets']]))
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${uid}` }, () => refresh([['notifications'], ['me']]))
        .subscribe();
    });
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      if (channel) sb.removeChannel(channel);
    };
  }, [qc]);
  return null;
}
