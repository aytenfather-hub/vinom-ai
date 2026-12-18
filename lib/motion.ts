/**
 * Motion tokens — the ONLY place durations/easings are defined.
 * Rules: animate transform/opacity only · ≤ 300ms page transitions · one signature motion at a time ·
 * everything collapses to a fade with prefers-reduced-motion or Settings → Appearance → Reduce motion.
 */
export const duration = { instant: 0.12, fast: 0.16, base: 0.24, slow: 0.4 } as const; // seconds (Motion)
export const durationMs = { instant: 120, fast: 160, base: 240, slow: 400 } as const;
export const ease = { brand: [0.2, 0.8, 0.2, 1] as [number, number, number, number], out: [0.16, 1, 0.3, 1] as [number, number, number, number] };
export const easeCss = 'cubic-bezier(.2,.8,.2,1)';
export const spring = { type: 'spring', stiffness: 520, damping: 34, mass: 0.8 } as const;
export const springSoft = { type: 'spring', stiffness: 260, damping: 28 } as const;

/** Common variants */
export const fadeUp = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0, transition: { duration: duration.base, ease: ease.brand } },
};
export const fadeIn = { hidden: { opacity: 0 }, show: { opacity: 1, transition: { duration: duration.base } } };
export const stagger = (s = 0.04) => ({ hidden: {}, show: { transition: { staggerChildren: s } } });
/** Result reveal: blur → sharp (signature #4) */
export const reveal = {
  hidden: { opacity: 0, filter: 'blur(18px)', scale: 1.02 },
  show: { opacity: 1, filter: 'blur(0px)', scale: 1, transition: { duration: duration.slow * 1.6, ease: ease.out } },
};
/** Direction-aware slide (pass dir = 1 for LTR, -1 for RTL) */
export const slideX = (dir: 1 | -1, px = 16) => ({
  hidden: { opacity: 0, x: px * dir },
  show: { opacity: 1, x: 0, transition: { duration: duration.base, ease: ease.brand } },
  exit: { opacity: 0, x: -px * dir, transition: { duration: duration.fast } },
});
