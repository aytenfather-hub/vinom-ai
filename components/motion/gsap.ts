'use client';
import type { gsap as GsapType } from 'gsap';
import type { ScrollTrigger as ScrollTriggerType } from 'gsap/ScrollTrigger';
import type { SplitText as SplitTextType } from 'gsap/SplitText';

/**
 * Lazy GSAP loader (marketing pages only). gsap + ScrollTrigger + SplitText are fetched on first use,
 * never in the initial bundle, and registered once.
 */
export interface GsapKit {
  gsap: typeof GsapType;
  ScrollTrigger: typeof ScrollTriggerType;
  SplitText: typeof SplitTextType;
}

let kit: Promise<GsapKit> | null = null;

export function loadGsap(): Promise<GsapKit> {
  if (!kit) {
    kit = Promise.all([import('gsap'), import('gsap/ScrollTrigger'), import('gsap/SplitText')]).then(([g, st, sp]) => {
      g.gsap.registerPlugin(st.ScrollTrigger, sp.SplitText);
      // Lenis drives the native scroll position; keep ScrollTrigger in sync with its frames.
      const lenis = (window as unknown as { __lenis?: { on?: (e: string, cb: () => void) => void } }).__lenis;
      lenis?.on?.('scroll', st.ScrollTrigger.update);
      return { gsap: g.gsap, ScrollTrigger: st.ScrollTrigger, SplitText: sp.SplitText };
    });
  }
  return kit;
}

/** OS setting OR the in-app Settings → Appearance → Reduce motion flag. */
export function prefersReducedMotion() {
  if (typeof window === 'undefined') return true;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.reduceMotion === 'true';
}

/** Run a callback when the browser is idle (falls back to a timeout). Returns a cancel fn. */
export function onIdle(cb: () => void, timeout = 1500): () => void {
  const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
  if (w.requestIdleCallback) {
    const id = w.requestIdleCallback(cb, { timeout });
    return () => w.cancelIdleCallback?.(id);
  }
  const id = window.setTimeout(cb, 300);
  return () => window.clearTimeout(id);
}
