import { cn } from '@/lib/utils';

/** Shared hero for company/marketing sub-pages (about, enterprise, developers, contact, help, legal). */
export function PageHero({ eyebrow, title, body, children, className, align = 'start' }: {
  eyebrow?: React.ReactNode; title: React.ReactNode; body?: React.ReactNode; children?: React.ReactNode; className?: string; align?: 'start' | 'center';
}) {
  return (
    <section className={cn('container-page pb-10 pt-14 md:pb-14 md:pt-20', align === 'center' && 'text-center', className)}>
      <div className={cn('flex max-w-3xl flex-col gap-4', align === 'center' && 'mx-auto items-center')}>
        {eyebrow ? <span className="t-label text-text-muted">{eyebrow}</span> : null}
        <h1 className="t-display-xl text-balance">{title}</h1>
        {body ? <p className="max-w-2xl t-body-l text-text-muted text-pretty">{body}</p> : null}
        {children ? <div className={cn('mt-2 flex flex-wrap gap-2', align === 'center' && 'justify-center')}>{children}</div> : null}
      </div>
    </section>
  );
}

export function SectionHeading({ eyebrow, title, body, className, id }: { eyebrow?: React.ReactNode; title: React.ReactNode; body?: React.ReactNode; className?: string; id?: string }) {
  return (
    <div className={cn('mb-8 flex max-w-2xl flex-col gap-3', className)}>
      {eyebrow ? <span className="t-label text-text-muted">{eyebrow}</span> : null}
      <h2 id={id} className="t-display-m text-balance">{title}</h2>
      {body ? <p className="t-body-l text-text-muted text-pretty">{body}</p> : null}
    </div>
  );
}
