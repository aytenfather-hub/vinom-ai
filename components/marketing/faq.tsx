'use client';
import * as React from 'react';
import { Plus } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Accessible FAQ accordion (single open item). Answers are server-rendered (SEO) and hidden when closed. */
export function Faq({ items, idPrefix, className, defaultOpen = 0 }: { items: { q: string; a: string }[]; idPrefix: string; className?: string; defaultOpen?: number | null }) {
  const [open, setOpen] = React.useState<number | null>(defaultOpen);
  return (
    <div className={cn('rounded-lg border border-line bg-surface-1 px-4 md:px-6', className)}>
      {items.map((it, i) => {
        const isOpen = open === i;
        return (
          <div key={i} className="border-b border-line last:border-b-0">
            <h3>
              <button
                type="button"
                id={`${idPrefix}-q${i}`}
                aria-controls={`${idPrefix}-a${i}`}
                aria-expanded={isOpen}
                data-testid={`${idPrefix}-q${i}`}
                onClick={() => setOpen(isOpen ? null : i)}
                className="flex min-h-14 w-full items-center justify-between gap-4 py-4 text-start text-[16px] font-semibold text-text"
              >
                {it.q}
                <Plus className={cn('size-4 shrink-0 text-text-muted transition-transform duration-200', isOpen && 'rotate-45')} aria-hidden />
              </button>
            </h3>
            <div id={`${idPrefix}-a${i}`} role="region" aria-labelledby={`${idPrefix}-q${i}`} hidden={!isOpen} className="animate-[fade-in_.24s_ease] pb-5">
              <p className="max-w-3xl t-body text-text-muted">{it.a}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
