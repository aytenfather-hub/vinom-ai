'use client';
import * as React from 'react';
import { Slot } from 'radix-ui';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

/**
 * Buttons. Brand rule: only PRIMARY actions are pills (variant="primary" → ember pill).
 * Everything else uses radius-md. Text on ember is always on-ember (ink), never white.
 */
export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap t-label transition-[background-color,color,border-color,transform,opacity] duration-150 ease-[var(--ease-brand)] active:scale-[.98] disabled:opacity-50 disabled:pointer-events-none select-none [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        primary: 'rounded-pill bg-ember text-on-ember shadow-ember hover:brightness-110 font-bold',
        secondary: 'rounded-md bg-surface-2 text-text border border-line hover:bg-surface-3',
        ghost: 'rounded-md text-text hover:bg-surface-2',
        outline: 'rounded-md border border-line text-text hover:bg-surface-2',
        subtle: 'rounded-md bg-surface-2 text-text-muted hover:text-text hover:bg-surface-3',
        danger: 'rounded-md bg-surface-2 text-danger border border-line hover:bg-surface-3',
        link: 'text-ember-ink underline-offset-4 hover:underline p-0 h-auto',
        bone: 'rounded-pill bg-text text-ink hover:opacity-90 font-bold',
      },
      size: {
        sm: 'h-8 px-3',
        md: 'h-10 px-4',
        lg: 'h-12 px-6 text-[15px]',
        xl: 'h-14 px-8 text-[16px]',
        icon: 'size-10 rounded-md',
        'icon-sm': 'size-8 rounded-sm',
      },
    },
    defaultVariants: { variant: 'secondary', size: 'md' },
  },
);

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(({ className, variant, size, asChild, type, ...props }, ref) => {
  const Comp = asChild ? Slot.Root : 'button';
  return <Comp ref={ref} type={asChild ? undefined : (type ?? 'button')} className={cn(buttonVariants({ variant, size }), className)} {...props} />;
});
Button.displayName = 'Button';
