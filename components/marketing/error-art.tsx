'use client';
import { motion } from 'motion/react';
import { useReducedMotionSafe } from '@/lib/use-reduced-motion';
import { SPARK_PATH } from '@/components/brand/logo';

/** Animated "404" art: a spark that drifts and blinks out of a dashed frame. */
export function NotFoundArt({ code = '404' }: { code?: string }) {
  const reduce = useReducedMotionSafe();
  return (
    <div className="relative grid place-items-center" aria-hidden>
      <span className="font-[family-name:var(--font-display)] text-[clamp(96px,22vw,200px)] font-extrabold leading-none text-surface-3">{code}</span>
      <motion.svg viewBox="69 11 22 22" className="absolute size-14 text-ember" fill="currentColor" animate={reduce ? undefined : { rotate: [0, 90, 90, 180], scale: [1, 1.3, 0.9, 1], y: [0, -8, 0, 0] }} transition={{ duration: 3.2, repeat: Infinity, ease: [0.2, 0.8, 0.2, 1] }}>
        <path d={SPARK_PATH} />
      </motion.svg>
    </div>
  );
}
