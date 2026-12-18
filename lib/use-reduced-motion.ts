'use client';
import * as React from 'react';
import { useReducedMotion } from 'motion/react';

/**
 * Hydration-safe reduced-motion flag: `false` during SSR and the first client render, then the real value
 * (OS setting or the in-app "Reduce motion" preference). Use this instead of motion's useReducedMotion in markup.
 */
export function useReducedMotionSafe() {
  const os = useReducedMotion();
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);
  if (!mounted) return false;
  return !!os || document.documentElement.dataset.reduceMotion === 'true';
}
