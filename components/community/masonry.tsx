'use client';
import * as React from 'react';
import { cn } from '@/lib/utils';

const QUERIES: [string, number][] = [['(min-width: 1024px)', 4], ['(min-width: 640px)', 3]];

function subscribe(cb: () => void) {
  const mqs = QUERIES.map(([q]) => window.matchMedia(q));
  mqs.forEach((m) => m.addEventListener('change', cb));
  return () => mqs.forEach((m) => m.removeEventListener('change', cb));
}
const snapshot = (max: number) => () => {
  for (const [q, n] of QUERIES) if (window.matchMedia(q).matches) return Math.min(n, max);
  return 2;
};

/** Responsive column count (2 / 3 / 4). Server snapshot = 2 (mobile-first, no hydration mismatch). */
export function useColumnCount(max = 4) {
  const get = React.useMemo(() => snapshot(max), [max]);
  return React.useSyncExternalStore(subscribe, get, () => 2);
}

/**
 * Stable masonry: items are placed into the currently shortest column using their aspect ratio,
 * so appending a page ("Load more") never reshuffles what is already on screen.
 */
export function Masonry<T>({ items, getRatio, getKey, render, className, max = 4 }: {
  items: T[]; getRatio: (item: T) => number; getKey: (item: T) => string; render: (item: T, index: number) => React.ReactNode; className?: string; max?: number;
}) {
  const cols = useColumnCount(max);
  const columns = React.useMemo(() => {
    const out: { item: T; index: number }[][] = Array.from({ length: cols }, () => []);
    const heights = new Array(cols).fill(0);
    items.forEach((item, index) => {
      let c = 0;
      for (let k = 1; k < cols; k++) if (heights[k] < heights[c] - 0.01) c = k;
      out[c].push({ item, index });
      heights[c] += getRatio(item) + 0.12; // + caption row
    });
    return out;
  }, [items, cols, getRatio]);
  return (
    <div className={cn('flex items-start gap-3 sm:gap-4', className)}>
      {columns.map((col, i) => (
        <div key={i} className="flex min-w-0 flex-1 flex-col gap-4 sm:gap-5">
          {col.map(({ item, index }) => <React.Fragment key={getKey(item)}>{render(item, index)}</React.Fragment>)}
        </div>
      ))}
    </div>
  );
}
