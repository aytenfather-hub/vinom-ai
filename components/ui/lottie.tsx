'use client';
import * as React from 'react';
import { cn } from '@/lib/utils';
import { Spark } from './spark';

export type LottieName = 'spark' | 'loading' | 'success' | 'error';

/**
 * Tiny Lottie player (lottie-web light build, lazy-loaded only when an icon mounts).
 * Falls back to a static icon with reduced motion or before load.
 */
export function LottieIcon({ name, className, loop = name !== 'success' && name !== 'error' }: { name: LottieName; className?: string; loop?: boolean }) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [ready, setReady] = React.useState(false);
  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.reduceMotion === 'true';
    if (reduce) return;
    let anim: { destroy: () => void } | undefined;
    let cancelled = false;
    (async () => {
      const [{ default: lottie }, data] = await Promise.all([
        import('lottie-web/build/player/lottie_light'),
        fetch(`/lottie/${name}.json`).then((r) => r.json()),
      ]);
      if (cancelled || !el) return;
      anim = lottie.loadAnimation({ container: el, renderer: 'svg', loop, autoplay: true, animationData: data });
      setReady(true);
    })().catch(() => {});
    return () => { cancelled = true; anim?.destroy(); };
  }, [name, loop]);
  return (
    <div className={cn('relative grid place-items-center', className)} aria-hidden>
      <div ref={ref} className="absolute inset-0" />
      {!ready && <Spark className={cn('size-1/2', name === 'error' ? 'text-danger' : name === 'success' ? 'text-success' : 'text-ember')} />}
    </div>
  );
}
