'use client';
import * as React from 'react';
import { animate } from 'motion/react';
import { useReducedMotionSafe } from '@/lib/use-reduced-motion';

/**
 * Signature #3 — credit number roll: counts from the previous value to the new one.
 * Calls onChangeDirection so the spark can flash.
 */
export function NumberRoll({ value, className, durationMs = 600 }: { value: number; className?: string; durationMs?: number }) {
  const ref = React.useRef<HTMLSpanElement>(null);
  const prev = React.useRef(value);
  const reduce = useReducedMotionSafe();
  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const from = prev.current;
    prev.current = value;
    if (reduce || from === value || document.documentElement.dataset.reduceMotion === 'true') {
      el.textContent = value.toLocaleString('en-US');
      return;
    }
    const controls = animate(from, value, {
      duration: durationMs / 1000,
      ease: [0.2, 0.8, 0.2, 1],
      onUpdate: (v) => { el.textContent = Math.round(v).toLocaleString('en-US'); },
    });
    return () => controls.stop();
  }, [value, reduce, durationMs]);
  return <span ref={ref} className={className} dir="ltr">{value.toLocaleString('en-US')}</span>;
}
