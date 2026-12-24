'use client';
import * as React from 'react';
import { api } from '@/lib/api/client';
import { useMe } from '@/lib/api/hooks';

const ReviewDialog = React.lazy(() => import('./review-dialog'));

/** Fired by the studios (and the live-update bridge) when one of this person's generations has just succeeded. */
export const GEN_SUCCEEDED = 'vinom:generation-succeeded';
const seen = new Set<string>();
export function announceGenerationSucceeded(id: string) {
  if (typeof window === 'undefined' || !id || seen.has(id)) return;
  seen.add(id);
  window.dispatchEvent(new CustomEvent(GEN_SUCCEEDED, { detail: { id } }));
}

/**
 * The "rate VINOM" window after a successful generation. The server decides when (first success, then at most
 * once every 5 successes, never after a review) and records each showing; it waits 2.5 s so the result is seen first.
 */
export function ReviewPrompt() {
  const { data: me } = useMe();
  const uid = me?.user?.id;
  const [state, setState] = React.useState<{ open: boolean; rewardOpen: boolean; rewardAmount: number } | null>(null);
  React.useEffect(() => {
    if (!uid) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let asking = false;
    const onDone = () => {
      if (asking || timer) return;
      timer = setTimeout(() => {
        timer = null;
        asking = true;
        api<{ show: boolean; rewardOpen: boolean; rewardAmount: number }>('/api/reviews/prompt', { method: 'POST' })
          .then((r) => { if (r.show) setState({ open: true, rewardOpen: r.rewardOpen, rewardAmount: r.rewardAmount }); })
          .catch(() => undefined)
          .finally(() => { asking = false; });
      }, 2500);
    };
    window.addEventListener(GEN_SUCCEEDED, onDone);
    return () => { window.removeEventListener(GEN_SUCCEEDED, onDone); if (timer) clearTimeout(timer); };
  }, [uid]);
  if (!state) return null;
  return (
    <React.Suspense fallback={null}>
      <ReviewDialog open={state.open} onOpenChange={(o) => setState((s) => (s ? { ...s, open: o } : s))} source="prompt" rewardOpen={state.rewardOpen} rewardAmount={state.rewardAmount} />
    </React.Suspense>
  );
}
