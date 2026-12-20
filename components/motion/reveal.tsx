'use client';
import * as React from 'react';
import { cn } from '@/lib/utils';
import { loadGsap, prefersReducedMotion } from './gsap';

/** fires `run` once, just before `el` scrolls into view (120px early). Content is never hidden before that. */
function onNearView(el: Element, run: () => void): () => void {
  const io = new IntersectionObserver((entries) => {
    if (entries.some((e) => e.isIntersecting)) { io.disconnect(); run(); }
  }, { rootMargin: '0px 0px 120px 0px' });
  io.observe(el);
  return () => io.disconnect();
}

/**
 * Scroll reveal. Children that start below the fold rise in as they reach the screen.
 * Content is visible by default: nothing is hidden until the moment it enters, and the Web Animations API
 * restores it on its own when the animation ends, so a still capture, a crawler or a fast scroll never
 * sees an empty block. No-op with reduced motion and on touch devices.
 */
export function Reveal({ children, className, stagger = 0.08, y = 28, as = 'div', id }: {
  children: React.ReactNode; className?: string; stagger?: number; y?: number; as?: 'div' | 'section' | 'ul'; id?: string;
}) {
  const ref = React.useRef<HTMLElement>(null);
  React.useEffect(() => {
    const el = ref.current;
    if (!el || prefersReducedMotion() || window.matchMedia('(hover: none)').matches || typeof IntersectionObserver === 'undefined') return;
    const marked = el.querySelectorAll<HTMLElement>('[data-reveal]');
    const all = marked.length ? Array.from(marked) : (Array.from(el.children) as HTMLElement[]);
    const targets = all.filter((n) => n.getBoundingClientRect().top > window.innerHeight);
    if (!targets.length) return;
    const anims: Animation[] = [];
    const io = new IntersectionObserver((entries) => {
      let i = 0;
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        io.unobserve(e.target);
        anims.push((e.target as HTMLElement).animate(
          [{ opacity: 0, transform: `translateY(${y}px)` }, { opacity: 1, transform: 'none' }],
          { duration: 700, delay: Math.min(i++, 6) * stagger * 1000, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards' },
        ));
      }
    }, { rootMargin: '0px 0px 120px 0px' });
    targets.forEach((t) => io.observe(t));
    return () => { io.disconnect(); anims.forEach((a) => a.cancel()); };
  }, [stagger, y]);
  const Tag = as as 'div';
  return <Tag ref={ref as React.Ref<HTMLDivElement>} id={id} className={className}>{children}</Tag>;
}

/**
 * Heading with a SplitText reveal (words rise out of a line mask). Arabic is split by words only so
 * letters stay joined. `trigger="load"` = hero (hidden until ready, CSS fallback fades it in after 1.6s);
 * `trigger="scroll"` = section headings below the fold.
 */
export function SplitReveal({ children, as = 'h2', className, trigger = 'scroll', delay = 0, id }: {
  children: React.ReactNode; as?: 'h1' | 'h2' | 'h3' | 'p'; className?: string; trigger?: 'load' | 'scroll'; delay?: number; id?: string;
}) {
  const ref = React.useRef<HTMLHeadingElement>(null);
  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const show = () => { el.style.animation = 'none'; el.style.opacity = '1'; };
    if (prefersReducedMotion()) { show(); return; }
    // Phones/tablets: a plain CSS fade that already runs from the first paint (class below) — no GSAP download,
    // no word splitting on a slow CPU, and the headline never waits for hydration (LCP).
    if (window.matchMedia('(hover: none)').matches) return;
    if (trigger === 'scroll' && el.getBoundingClientRect().top < window.innerHeight) return;
    let revert = () => {};
    let dead = false;
    const run = () => loadGsap().then(({ gsap, SplitText }) => {
      if (dead) return;
      // the CSS fallback already revealed it — don't animate twice
      if (trigger === 'load' && getComputedStyle(el).opacity === '1') return;
      show();
      const split = SplitText.create(el, {
        type: 'words,lines',
        mask: 'lines',
        aria: 'auto',
        autoSplit: true,
        onSplit: (self) =>
          gsap.from(self.words, {
            yPercent: 115,
            opacity: 0,
            duration: 0.9,
            stagger: 0.07,
            delay,
            ease: 'power4.out',
          }),
      });
      revert = () => split.revert();
    });
    let cancel = () => {};
    // scroll headings stay visible until they are about to enter the screen, then split and rise
    if (trigger === 'load') run();
    else if (typeof IntersectionObserver === 'undefined') return;
    else cancel = onNearView(el, run);
    return () => { dead = true; cancel(); revert(); };
  }, [trigger, delay]);
  const Tag = as;
  return (
    <Tag
      ref={ref}
      id={id}
      className={cn(
        trigger === 'load' && 'opacity-0 animate-[fade-in_.5s_ease_1.6s_forwards] [@media(hover:none)]:animate-[fade-in_.5s_ease_.1s_forwards] motion-reduce:animate-none motion-reduce:opacity-100 reduce:animate-none reduce:opacity-100',
        className,
      )}
    >
      {children}
    </Tag>
  );
}
