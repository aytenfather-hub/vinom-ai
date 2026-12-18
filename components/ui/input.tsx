import * as React from 'react';
import { cn } from '@/lib/utils';

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(({ className, ...props }, ref) => (
  <input
    ref={ref}
    className={cn(
      'h-11 w-full rounded-md border border-line bg-surface-2 px-3.5 t-body text-text placeholder:text-text-muted/70 outline-none transition-colors focus:border-ultra focus:ring-2 focus:ring-ultra-soft disabled:opacity-50 aria-invalid:border-danger',
      className,
    )}
    {...props}
  />
));
Input.displayName = 'Input';

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    className={cn(
      'w-full resize-none rounded-md border border-line bg-surface-2 px-3.5 py-3 t-body text-text placeholder:text-text-muted/70 outline-none transition-colors focus:border-ultra focus:ring-2 focus:ring-ultra-soft disabled:opacity-50',
      className,
    )}
    {...props}
  />
));
Textarea.displayName = 'Textarea';

export function Label({ className, ...props }: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return <label className={cn('t-label text-text-muted', className)} {...props} />;
}

export function Field({ label, hint, error, children, className, htmlFor }: { label?: React.ReactNode; hint?: React.ReactNode; error?: React.ReactNode; children: React.ReactNode; className?: string; htmlFor?: string }) {
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      {label ? <Label htmlFor={htmlFor}>{label}</Label> : null}
      {children}
      {error ? <p className="t-caption text-danger" role="alert">{error}</p> : hint ? <p className="t-caption text-text-muted">{hint}</p> : null}
    </div>
  );
}
