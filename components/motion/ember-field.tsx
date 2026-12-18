'use client';
import * as React from 'react';
import { cn } from '@/lib/utils';
import { onIdle, prefersReducedMotion } from './gsap';

type NavExtras = Navigator & { connection?: { saveData?: boolean }; deviceMemory?: number };

/** Decide if the device can afford the WebGL ember field. */
export function canRunEmbers() {
  if (typeof window === 'undefined' || prefersReducedMotion()) return false;
  const nav = navigator as NavExtras;
  // automated browsers (tests/screenshots) get the static fallback — deterministic & no GPU readback warnings
  if (nav.connection?.saveData || nav.webdriver) return false;
  const coarse = window.matchMedia('(hover: none), (pointer: coarse)').matches;
  const weak = (nav.hardwareConcurrency ?? 4) <= 4 || (nav.deviceMemory ?? 4) < 4;
  return !(coarse && weak);
}

/**
 * Hero background: a static token-coloured glow (always, zero JS) + the WebGL ember field,
 * dynamically imported after the browser is idle on capable devices only.
 */
export function EmberField({ className, count }: { className?: string; count?: number }) {
  const ref = React.useRef<HTMLCanvasElement>(null);
  const [on, setOn] = React.useState(false);
  React.useEffect(() => {
    if (!canRunEmbers()) return;
    let stop = () => {};
    let dead = false;
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    const cancel = onIdle(() => {
      import('./ember-gl').then(({ startEmbers }) => {
        if (dead || !ref.current) return;
        stop = startEmbers(ref.current, { count: count ?? (coarse ? 80 : 220) });
        setOn(true);
      });
    }, 2500);
    return () => { dead = true; cancel(); stop(); };
  }, [count]);
  return (
    <div aria-hidden className={cn('pointer-events-none absolute inset-0 overflow-hidden', className)}>
      <div className="absolute inset-0 bg-[radial-gradient(70%_55%_at_50%_105%,color-mix(in_oklab,var(--ember)_26%,transparent),transparent_70%)]" />
      <div className="absolute inset-x-0 bottom-0 h-1/2 bg-[radial-gradient(40%_60%_at_20%_100%,color-mix(in_oklab,var(--ember-ink)_10%,transparent),transparent_70%)] rtl:-scale-x-100" />
      <canvas ref={ref} className={cn('absolute inset-0 size-full opacity-0 transition-opacity duration-1000', on && 'opacity-100')} />
    </div>
  );
}
