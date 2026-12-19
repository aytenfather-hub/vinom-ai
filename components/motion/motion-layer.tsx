'use client';
import * as React from 'react';
import { useFeature } from '@/lib/api/catalog';
import { prefersReducedMotion } from './gsap';

const PRIMARY = 'a.rounded-pill.bg-ember, button.rounded-pill.bg-ember';
const CARD = '.group\\/tilt';
const PULL = 0.22; // share of the pointer offset a primary button follows
const MAX = 6; // px

/**
 * Motion polish for marketing pages (flag `ui.motion`, off by default). Nothing is added to the layout:
 *  - magnetic: primary (ember pill) buttons lean up to 6px toward the pointer and spring back;
 *  - spotlight: every tilt card in the hovered grid gets its border lit from the pointer position.
 * Delegated listeners only; mouse pointers only; nothing with reduced motion.
 */
export function MotionLayer() {
  const on = useFeature('ui.motion');
  React.useEffect(() => {
    if (!on || prefersReducedMotion() || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    const root = document.documentElement;
    root.dataset.motion = 'on';
    let pulled: HTMLElement | null = null;
    let raf = 0;
    let last: PointerEvent | null = null;
    const release = () => { if (pulled) { pulled.style.translate = ''; pulled = null; } };
    const frame = () => {
      raf = 0;
      const e = last;
      if (!e) return;
      const target = e.target instanceof Element ? e.target : null;
      const btn = target?.closest<HTMLElement>(PRIMARY) ?? null;
      if (btn !== pulled) release();
      if (btn && !btn.matches(':disabled')) {
        const r = btn.getBoundingClientRect();
        const dx = Math.max(-MAX, Math.min(MAX, (e.clientX - (r.left + r.width / 2)) * PULL));
        const dy = Math.max(-MAX, Math.min(MAX, (e.clientY - (r.top + r.height / 2)) * PULL));
        btn.style.transition = 'translate 180ms var(--ease-brand)';
        btn.style.translate = `${dx.toFixed(1)}px ${dy.toFixed(1)}px`;
        pulled = btn;
      }
      const card = target?.closest<HTMLElement>(CARD);
      const grid = card?.parentElement?.parentElement ?? card?.parentElement;
      if (grid) {
        for (const c of grid.querySelectorAll<HTMLElement>(CARD)) {
          const r = c.getBoundingClientRect();
          c.style.setProperty('--sx', `${e.clientX - r.left}px`);
          c.style.setProperty('--sy', `${e.clientY - r.top}px`);
        }
      }
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      last = e;
      if (!raf) raf = requestAnimationFrame(frame);
    };
    const leave = () => release();
    document.addEventListener('pointermove', move, { passive: true });
    document.addEventListener('pointerleave', leave);
    return () => {
      cancelAnimationFrame(raf);
      release();
      delete root.dataset.motion;
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerleave', leave);
    };
  }, [on]);
  return null;
}
