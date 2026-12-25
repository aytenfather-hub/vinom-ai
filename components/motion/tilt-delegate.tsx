'use client';
import * as React from 'react';
import { prefersReducedMotion } from './gsap';

/** The math of the tilt (exported for tests): pointer position inside the card → transform and sheen position. */
export function tiltFor(px: number, py: number, max: number) {
  return {
    transform: `perspective(900px) rotateX(${(0.5 - py) * max * 2}deg) rotateY(${(px - 0.5) * max * 2}deg) translateZ(0)`,
    mx: `${px * 100}%`,
    my: `${py * 100}%`,
  };
}

/**
 * One pointer listener for every server-rendered tilt card (`[data-tilt]`, see tilt-static.tsx). Mouse only, on
 * devices that hover, and never with reduced motion. At most one update per animation frame.
 */
export function TiltDelegate() {
  React.useEffect(() => {
    if (prefersReducedMotion() || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    let current: HTMLElement | null = null;
    let frame = 0;
    let last: PointerEvent | null = null;
    const reset = () => { if (current) current.style.transform = ''; current = null; };
    const apply = () => {
      frame = 0;
      const e = last;
      if (!e) return;
      const el = e.target instanceof Element ? (e.target.closest('[data-tilt]') as HTMLElement | null) : null;
      if (el !== current) reset();
      if (!el) return;
      current = el;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const t = tiltFor((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, Number(el.dataset.tilt) || 7);
      el.style.transform = t.transform;
      el.style.setProperty('--mx', t.mx);
      el.style.setProperty('--my', t.my);
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      last = e;
      if (!frame) frame = requestAnimationFrame(apply);
    };
    const onOut = (e: PointerEvent) => { if (!e.relatedTarget) reset(); };
    document.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerout', onOut, { passive: true });
    window.addEventListener('blur', reset);
    return () => {
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerout', onOut);
      window.removeEventListener('blur', reset);
      if (frame) cancelAnimationFrame(frame);
      reset();
    };
  }, []);
  return null;
}
