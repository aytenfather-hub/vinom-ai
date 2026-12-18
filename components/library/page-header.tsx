import * as React from 'react';
import { cn } from '@/lib/utils';

/** Page title block for library pages: display heading + muted subtitle + optional actions (end side). */
export function PageHeader({ title, subtitle, actions, className, children }: {
  title: React.ReactNode; subtitle?: React.ReactNode; actions?: React.ReactNode; className?: string; children?: React.ReactNode;
}) {
  return (
    <header className={cn('flex flex-wrap items-end justify-between gap-x-6 gap-y-4', className)}>
      <div className="min-w-0">
        <h1 className="t-display-l text-text">{title}</h1>
        {subtitle ? <p className="mt-2 max-w-2xl t-body-l text-text-muted">{subtitle}</p> : null}
        {children}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}

/** Section heading row: title + "see all" style link at the end. */
export function SectionHead({ title, action, id }: { title: React.ReactNode; action?: React.ReactNode; id?: string }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-4">
      <h2 id={id} className="t-display-m text-text">{title}</h2>
      {action}
    </div>
  );
}
