import { cn } from '@/lib/utils';

/** The ✦ spark — brand mark detail AND the credit symbol everywhere. Path from brand/logos. */
export function Spark({ className, title }: { className?: string; title?: string }) {
  return (
    <svg viewBox="69 11 22 22" className={cn('inline-block size-[0.9em] shrink-0', className)} aria-hidden={title ? undefined : true} role={title ? 'img' : undefined} fill="currentColor">
      {title ? <title>{title}</title> : null}
      <path d="M80 11 C80.968 19.58 82.42 21.032 91 22 C82.42 22.968 80.968 24.42 80 33 C79.032 24.42 77.58 22.968 69 22 C77.58 21.032 79.032 19.58 80 11 Z" />
    </svg>
  );
}

/** "✦ 30" credit amount in the mono credits style. */
export function Credits({ value, className, sparkClassName }: { value: number | string; className?: string; sparkClassName?: string }) {
  return (
    <span className={cn('t-credits inline-flex items-center gap-1 tabular-nums', className)} dir="ltr">
      <Spark className={cn('size-[0.85em]', sparkClassName)} />
      {value}
    </span>
  );
}
