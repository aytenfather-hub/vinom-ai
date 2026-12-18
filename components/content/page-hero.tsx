import * as React from 'react';
import { cn } from '@/lib/utils';
import { Reveal } from './reveal';

/** Shared header for public content pages: eyebrow, display title, lede, optional actions/aside. */
export function PageHero({ eyebrow, title, lede, actions, aside, className }: {
  eyebrow?: React.ReactNode; title: React.ReactNode; lede?: React.ReactNode; actions?: React.ReactNode; aside?: React.ReactNode; className?: string;
}) {
  return (
    <header className={cn('container-page grid gap-8 pb-8 pt-10 md:pt-16 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end', className)}>
      <Reveal className="min-w-0 max-w-3xl">
        {eyebrow ? <p className="mb-3 t-label text-text-muted">{eyebrow}</p> : null}
        <h1 className="t-display-l text-balance break-words">{title}</h1>
        {lede ? <p className="mt-4 max-w-2xl t-body-l text-text-muted text-pretty">{lede}</p> : null}
        {actions ? <div className="mt-6 flex flex-wrap items-center gap-3">{actions}</div> : null}
      </Reveal>
      {aside ? <Reveal delay={0.08} className="min-w-0">{aside}</Reveal> : null}
    </header>
  );
}
