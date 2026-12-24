import * as React from 'react';
import { cn } from '@/lib/utils';

/**
 * Signature #7 — 3D tilt card, server-rendered. Same look and motion as the client TiltCard (tilt-card.tsx, kept),
 * but the card itself ships no JavaScript: one listener for the whole page (TiltDelegate, mounted once in the
 * layout) moves whichever `[data-tilt]` card the mouse is over. The home page shows dozens of cards, and hydrating
 * one client component per card was the largest share of its main-thread time on phones.
 * Touch devices and reduced motion get a flat card (the listener ignores them).
 */
export function TiltCard({ children, className, max = 7 }: { children: React.ReactNode; className?: string; max?: number }) {
  return (
    <div
      data-tilt={max}
      className={cn('group/tilt relative transition-transform duration-300 ease-[var(--ease-brand)] hover:will-change-transform [transform-style:preserve-3d]', className)}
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
