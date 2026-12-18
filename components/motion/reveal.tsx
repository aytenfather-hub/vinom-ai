'use client';
import * as React from 'react';
import { cn } from '@/lib/utils';
import { loadGsap, onIdle, prefersReducedMotion } from './gsap';

/**
 * Scroll reveal (GSAP ScrollTrigger, lazy). Animates `[data-reveal]` descendants (or direct children)
 * that start BELOW the fold, so nothing visible ever flashes. No-op with reduced motion and on touch devices.
 */
export function Reveal({ children, className, stagger = 0.08, y = 28, as = 'div', id }: {
  children: React.ReactNode; className?: string; stagger?: number; y?: number; as?: 'div' | 'section' | 'ul'; id?: string;
}) {
  const ref = React.useRef<HTMLElement>(null);
  React.useEffect(() => {
    const el = ref.current;
    // touch devices skip scroll reveals (like Lenis): content is simply there, no GSAP on a phone CPU
    if (!el || prefersReducedMotion() || window.matchMedia('(hover: none)').matches) return;
    let revert = () => {};
    let dead = false;
    const cancel = onIdle(() => {
      loadGsap().then(({ gsap, ScrollTrigger }) => {
        if (dead) return;
        const marked = el.querySelectorAll<HTMLElement>('[data-reveal]');
        const all = marked.length ? Array.from(marked) : (Array.from(el.children) as HTMLElement[]);
        const targets = all.filter((n) => n.getBoundingClientRect().top > window.innerHeight);
        if (!targets.length) return;
        const ctx = gsap.context(() => {
          gsap.set(targets, { opacity: 0, y });
          ScrollTrigger.batch(targets, {
            start: 'top 92%',
            once: true,
            onEnter: (batch) => gsap.to(batch, { opacity: 1, y: 0, duration: 0.8, stagger, ease: 'power3.out', overwrite: true, clearProps: 'transform' }),
          });
        }, el);
        revert = () => ctx.revert();
      });
    });
    return () => { dead = true; cancel(); revert(); };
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
    // Phones/tablets: a plain CSS fade (no GSAP download or word splitting on a slow CPU).
    if (window.matchMedia('(hover: none)').matches) {
      if (trigger === 'load') el.style.animation = 'fade-in .5s ease .1s forwards';
      return;
    }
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
            scrollTrigger: trigger === 'scroll' ? { trigger: el, start: 'top 88%', once: true } : undefined,
          }),
      });
      revert = () => split.revert();
    });
    let cancel = () => {};
    if (trigger === 'load') run();
    else cancel = onIdle(run);
    return () => { dead = true; cancel(); revert(); };
  }, [trigger, delay]);
  const Tag = as;
  return (
    <Tag
      ref={ref}
      id={id}
      className={cn(
        trigger === 'load' && 'opacity-0 animate-[fade-in_.5s_ease_1.6s_forwards] motion-reduce:animate-none motion-reduce:opacity-100 reduce:animate-none reduce:opacity-100',
        className,
      )}
    >
      {children}
    </Tag>
  );
}
