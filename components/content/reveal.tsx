'use client';
import * as React from 'react';

/**
 * Fade-up when the block is about to scroll into view. Visible by default (also in the server HTML):
 * only blocks that start below the fold animate, and the Web Animations API restores them on its own.
 */
export function Reveal({ children, className, delay = 0, as = 'div' }: { children: React.ReactNode; className?: string; delay?: number; as?: 'div' | 'section' | 'li' | 'article' }) {
  const ref = React.useRef<HTMLElement>(null);
  React.useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (el.getBoundingClientRect().top < window.innerHeight) return;
    let anim: Animation | undefined;
    const io = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      io.disconnect();
      anim = el.animate([{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 600, delay: delay * 1000, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards' });
    }, { rootMargin: '0px 0px 80px 0px' });
    io.observe(el);
    return () => { io.disconnect(); anim?.cancel(); };
  }, [delay]);
  const Tag = as as 'div';
  return <Tag ref={ref as React.Ref<HTMLDivElement>} className={className}>{children}</Tag>;
}
