'use client';
import * as React from 'react';
import { cn } from '@/lib/utils';
import { prefersReducedMotion } from './gsap';

/**
 * Signature #7 — 3D tilt card. Follows a mouse pointer (max ±`max`°) with a soft light sheen.
 * Touch devices and reduced motion get a flat card. Children stay server-rendered.
 */
export function TiltCard({ children, className, max = 7 }: { children: React.ReactNode; className?: string; max?: number }) {
  const ref = React.useRef<HTMLDivElement>(null);
  const enabled = React.useRef(false);
  React.useEffect(() => { enabled.current = !prefersReducedMotion() && window.matchMedia('(hover: hover) and (pointer: fine)').matches; }, []);
  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el || !enabled.current || e.pointerType !== 'mouse') return;
    const r = el.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width;
    const py = (e.clientY - r.top) / r.height;
    el.style.transform = `perspective(900px) rotateX(${(0.5 - py) * max * 2}deg) rotateY(${(px - 0.5) * max * 2}deg) translateZ(0)`;
    el.style.setProperty('--mx', `${px * 100}%`);
    el.style.setProperty('--my', `${py * 100}%`);
  };
  const onLeave = () => { if (ref.current) ref.current.style.transform = ''; };
  return (
    <div
      ref={ref}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
      className={cn('group/tilt relative transition-transform duration-300 ease-[var(--ease-brand)] will-change-transform [transform-style:preserve-3d]', className)}
    >
      {children}
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 rounded-[inherit] opacity-0 transition-opacity duration-300 group-hover/tilt:opacity-100"
        style={{ background: 'radial-gradient(420px circle at var(--mx, 50%) var(--my, 50%), color-mix(in oklab, var(--bone) 9%, transparent), transparent 45%)' }}
      />
    </div>
  );
}
