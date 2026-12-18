'use client';
import * as React from 'react';
import { cn } from '@/lib/utils';
import { prefersReducedMotion } from './gsap';

/**
 * Signature #6 — cursor ember glow. A soft ember light that follows the pointer inside its
 * (relative, overflow-hidden) parent. Desktop / fine pointers only; off with reduced motion.
 */
export function CursorGlow({ className, size = 560 }: { className?: string; size?: number }) {
  const ref = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const el = ref.current;
    const host = el?.parentElement;
    if (!el || !host) return;
    if (prefersReducedMotion() || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    let raf = 0;
    const pos = { x: 0, y: 0, tx: 0, ty: 0 };
    const tick = () => {
      pos.x += (pos.tx - pos.x) * 0.14;
      pos.y += (pos.ty - pos.y) * 0.14;
      el.style.transform = `translate3d(${pos.x - size / 2}px, ${pos.y - size / 2}px, 0)`;
      raf = Math.abs(pos.tx - pos.x) + Math.abs(pos.ty - pos.y) > 0.5 ? requestAnimationFrame(tick) : 0;
    };
    const move = (e: PointerEvent) => {
      const r = host.getBoundingClientRect();
      pos.tx = e.clientX - r.left;
      pos.ty = e.clientY - r.top;
      el.style.opacity = '1';
      if (!raf) raf = requestAnimationFrame(tick);
    };
    const leave = () => { el.style.opacity = '0'; };
    host.addEventListener('pointermove', move);
    host.addEventListener('pointerleave', leave);
    return () => { cancelAnimationFrame(raf); host.removeEventListener('pointermove', move); host.removeEventListener('pointerleave', leave); };
  }, [size]);
  return (
    <div
      ref={ref}
      aria-hidden
      className={cn('pointer-events-none absolute left-0 top-0 rounded-full opacity-0 transition-opacity duration-500' /* physical left on purpose: follows clientX */, className)}
      style={{ width: size, height: size, background: 'radial-gradient(closest-side, color-mix(in oklab, var(--ember) 20%, transparent), transparent)' }}
    />
  );
}
