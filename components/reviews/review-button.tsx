'use client';
import * as React from 'react';
import { Star } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Link, usePathname } from '@/i18n/navigation';
import { useMe } from '@/lib/api/hooks';
import type { ReviewSource } from './review-dialog';

const ReviewDialog = React.lazy(() => import('./review-dialog'));

/**
 * «أضف تقييمك». Signed in: opens the review form (loaded on first use). Signed out: goes to log in and comes back
 * here with ?review=1, which opens the form at once. The reward line is shown only if the server says it is open.
 */
export function ReviewButton({ label, rewardOpen, rewardAmount, source = 'section', variant = 'primary', size = 'lg', testId = 'review-add', onDone }: {
  label: string; rewardOpen: boolean; rewardAmount: number; source?: ReviewSource; variant?: 'primary' | 'secondary' | 'bone'; size?: 'md' | 'lg'; testId?: string; onDone?: () => void;
}) {
  const { data: me, isFetched } = useMe();
  const pathname = usePathname();
  const [open, setOpen] = React.useState(false);
  const [loaded, setLoaded] = React.useState(false);
  const back = React.useRef<HTMLButtonElement>(null);
  const show = () => { setLoaded(true); setOpen(true); };

  // back from log-in with ?review=1: open the form once, then drop the parameter from the address
  React.useEffect(() => {
    if (!me?.user || typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (url.searchParams.get('review') !== '1') return;
    url.searchParams.delete('review');
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
    show();
  }, [me?.user]);

  if (isFetched && !me?.user) {
    return (
      <Button asChild variant={variant} size={size} data-testid={testId}>
        <Link href={`/login?next=${encodeURIComponent(`${pathname}?review=1`)}`}><Star aria-hidden />{label}</Link>
      </Button>
    );
  }
  return (
    <>
      <Button ref={back} type="button" variant={variant} size={size} onClick={show} onPointerEnter={() => setLoaded(true)} data-testid={testId}><Star aria-hidden />{label}</Button>
      {loaded ? (
        <React.Suspense fallback={null}>
          <ReviewDialog open={open} onOpenChange={setOpen} returnFocus={back} source={source} rewardOpen={rewardOpen} rewardAmount={rewardAmount} onDone={onDone} />
        </React.Suspense>
      ) : null}
    </>
  );
}

