import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

export const badgeVariants = cva('inline-flex items-center gap-1 rounded-[6px] px-1.5 py-0.5 text-[11px] font-semibold leading-none whitespace-nowrap', {
  variants: {
    variant: {
      neutral: 'bg-surface-3 text-text-muted',
      new: 'bg-ember-soft text-ember-ink',
      pro: 'bg-ultra-soft text-ultra',
      success: 'bg-surface-3 text-success',
      warning: 'bg-surface-3 text-warning',
      danger: 'bg-surface-3 text-danger',
      outline: 'border border-line text-text-muted',
      promo: 'bg-ember text-on-ember',
    },
  },
  defaultVariants: { variant: 'neutral' },
});

export function Badge({ className, variant, ...props }: React.HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

/** Small "Demo" tag for seeded/sample data. */
export function DemoTag({ className, label = 'Demo' }: { className?: string; label?: string }) {
  return <span className={cn('demo-badge', className)}>{label}</span>;
}
