'use client';
import * as React from 'react';
import { motion } from 'motion/react';
import { cn } from '@/lib/utils';
import { spring } from '@/lib/motion';

/**
 * Underline tabs (header nav style): active tab gets a 2px ember underline that slides via layoutId.
 * Controlled: value + onChange. For route tabs pass `asLink` render via items[].render.
 */
export function Tabs<T extends string>({ value, onChange, items, className, layoutId, size = 'md' }: {
  value: T; onChange: (v: T) => void; items: { value: T; label: React.ReactNode; count?: number }[]; className?: string; layoutId?: string; size?: 'sm' | 'md';
}) {
  const id = React.useId();
  return (
    <div role="tablist" className={cn('no-scrollbar flex items-center gap-1 overflow-x-auto border-b border-line', className)}>
      {items.map((it) => {
        const active = it.value === value;
        return (
          <button
            key={it.value}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(it.value)}
            className={cn('relative shrink-0 px-3 t-label transition-colors', size === 'sm' ? 'h-9' : 'h-11', active ? 'text-text' : 'text-text-muted hover:text-text')}
          >
            <span className="inline-flex items-center gap-1.5">
              {it.label}
              {it.count !== undefined && <span className="rounded-full bg-surface-3 px-1.5 py-0.5 font-mono text-[10px] text-text-muted">{it.count}</span>}
            </span>
            {active && <motion.span layoutId={layoutId ?? `tabs-${id}`} transition={spring} className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-ember" />}
          </button>
        );
      })}
    </div>
  );
}

/** Pill tabs (inside panels): surface-2 group, selected surface-3. */
export function PillTabs<T extends string>({ value, onChange, items, className, layoutId }: {
  value: T; onChange: (v: T) => void; items: { value: T; label: React.ReactNode; icon?: React.ReactNode }[]; className?: string; layoutId?: string;
}) {
  const id = React.useId();
  return (
    <div role="tablist" className={cn('no-scrollbar flex gap-1 overflow-x-auto rounded-md bg-surface-2 p-1', className)}>
      {items.map((it) => {
        const active = it.value === value;
        return (
          <button key={it.value} role="tab" type="button" aria-selected={active} onClick={() => onChange(it.value)} className={cn('relative flex h-9 flex-1 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-sm px-3 t-label transition-colors [&_svg]:size-4', active ? 'text-text' : 'text-text-muted hover:text-text')}>
            {active && <motion.span layoutId={layoutId ?? `ptabs-${id}`} transition={spring} className="absolute inset-0 rounded-sm bg-surface-3" />}
            <span className="relative z-10 inline-flex items-center gap-1.5">{it.icon}{it.label}</span>
          </button>
        );
      })}
    </div>
  );
}
