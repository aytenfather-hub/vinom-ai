'use client';
import * as React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { cn } from '@/lib/utils';
import { SPARK_PATH } from './logo';

/**
 * Signature #1 — logo entrance:
 *  1) the V is drawn with two strokes, 2) the spark flashes and turns a quarter, 3) the word types in letter by letter.
 */
export function LogoIntro({ className, size = 96, word = 'VINOM', onDone, showWord = true }: { className?: string; size?: number; word?: string; onDone?: () => void; showWord?: boolean }) {
  // read reduced-motion only after mount so SSR and the first client render match (no hydration mismatch)
  const reduceMq = useReducedMotion();
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);
  const reduce = mounted && !!reduceMq;
  const letters = [...word];
  React.useEffect(() => {
    const t = setTimeout(() => onDone?.(), reduce ? 50 : 1500);
    return () => clearTimeout(t);
  }, [onDone, reduce]);
  const draw = (delay: number) => ({ initial: { pathLength: reduce ? 1 : 0, opacity: reduce ? 1 : 0 }, animate: { pathLength: 1, opacity: 1 }, transition: { duration: reduce ? 0 : 0.42, delay: reduce ? 0 : delay, ease: [0.2, 0.8, 0.2, 1] as const } });
  return (
    <div className={cn('inline-flex items-center gap-4', className)} dir="ltr">
      <svg viewBox="0 0 100 100" width={size} height={size} aria-label="VINOM AI" role="img">
        <motion.rect width="100" height="100" rx="24" fill="var(--ember)" initial={{ scale: reduce ? 1 : 0.6, opacity: reduce ? 1 : 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: reduce ? 0 : 0.3, ease: [0.2, 0.8, 0.2, 1] }} style={{ transformOrigin: '50px 50px' }} />
        {/* V as two strokes */}
        <motion.path d="M30 30 L50 78" stroke="#0B0A0F" strokeWidth="15" strokeLinecap="square" fill="none" {...draw(0.25)} />
        <motion.path d="M70 30 L50 78" stroke="#0B0A0F" strokeWidth="15" strokeLinecap="square" fill="none" {...draw(0.5)} />
        <motion.path
          d={SPARK_PATH}
          fill="#0B0A0F"
          initial={{ scale: reduce ? 1 : 0, rotate: reduce ? 0 : -90, opacity: reduce ? 1 : 0 }}
          animate={{ scale: reduce ? 1 : [0, 1.35, 1], rotate: 0, opacity: 1 }}
          transition={{ duration: reduce ? 0 : 0.5, delay: reduce ? 0 : 0.85, ease: [0.2, 0.8, 0.2, 1] }}
          style={{ transformOrigin: '80px 22px' }}
        />
      </svg>
      {showWord && (
        <span className="font-[family-name:var(--font-display)] text-[clamp(28px,6vw,56px)] font-extrabold tracking-tight text-text" aria-hidden>
          {letters.map((ch, i) => (
            <motion.span key={i} className="inline-block" initial={{ opacity: reduce ? 1 : 0, y: reduce ? 0 : 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduce ? 0 : 0.24, delay: reduce ? 0 : 1.05 + i * 0.06 }}>
              {ch}
            </motion.span>
          ))}
        </span>
      )}
    </div>
  );
}
