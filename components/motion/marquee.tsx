import * as React from 'react';
import { cn } from '@/lib/utils';

/**
 * Infinite marquee (CSS only, RTL-aware: scrolls toward the reading start in both directions).
 * Content is duplicated once; the copy is aria-hidden. Pauses on hover; stops with reduced motion.
 */
export function Marquee({ children, duration = 40, className, itemClassName }: { children: React.ReactNode; duration?: number; className?: string; itemClassName?: string }) {
  return (
    <div className={cn('group relative overflow-hidden [mask-image:linear-gradient(90deg,transparent,var(--ink)_8%,var(--ink)_92%,transparent)]', className)}>
      <div
        className="flex w-max animate-marquee group-hover:[animation-play-state:paused] rtl:animate-marquee-rtl motion-reduce:animate-none reduce:animate-none"
        style={{ '--marquee-duration': `${duration}s` } as React.CSSProperties}
      >
        <div className={cn('flex shrink-0 items-center gap-10 pe-10', itemClassName)}>{children}</div>
        <div aria-hidden className={cn('flex shrink-0 items-center gap-10 pe-10', itemClassName)}>{children}</div>
      </div>
    </div>
  );
}
