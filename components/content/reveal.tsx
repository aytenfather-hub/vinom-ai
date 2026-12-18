'use client';
import * as React from 'react';
import { motion } from 'motion/react';
import { duration, ease } from '@/lib/motion';

/** Fade-up on first scroll into view. MotionConfig (reducedMotion="user") turns it into a plain fade. */
export function Reveal({ children, className, delay = 0, as = 'div' }: { children: React.ReactNode; className?: string; delay?: number; as?: 'div' | 'section' | 'li' | 'article' }) {
  const Comp = motion[as];
  return (
    <Comp
      className={className}
      initial={{ opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '0px 0px -40px 0px' }}
      transition={{ duration: duration.slow, ease: ease.brand, delay }}
    >
      {children}
    </Comp>
  );
}
