import * as React from 'react';
import { cn } from '@/lib/utils';
import { SplitReveal } from '@/components/motion/reveal';

/** Marketing section heading: eyebrow, SplitText title, subtitle and an optional action (end-aligned on desktop). */
export function SectionHeader({ eyebrow, title, subtitle, action, as = 'h2', className, align = 'start', id }: {
  eyebrow?: React.ReactNode; title: React.ReactNode; subtitle?: React.ReactNode; action?: React.ReactNode; as?: 'h1' | 'h2'; className?: string; align?: 'start' | 'center'; id?: string;
}) {
  return (
    <div className={cn('mb-8 flex flex-col gap-4 md:mb-10', align === 'center' ? 'items-center text-center' : 'md:flex-row md:items-end md:justify-between', className)}>
      <div className={cn('flex max-w-2xl flex-col gap-3', align === 'center' && 'items-center')}>
        {eyebrow ? <span className="t-label uppercase tracking-[.14em] text-text-muted">{eyebrow}</span> : null}
        <SplitReveal as={as} id={id} className="t-display-l">{title}</SplitReveal>
        {subtitle ? <p className="t-body-l text-text-muted">{subtitle}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

export function Section({ children, className, id, labelledBy }: { children: React.ReactNode; className?: string; id?: string; labelledBy?: string }) {
  return (
    <section id={id} aria-labelledby={labelledBy} className={cn('container-page py-16 md:py-24', className)}>
      {children}
    </section>
  );
}
