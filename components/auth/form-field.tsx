'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { Eye, EyeOff } from 'lucide-react';
import { Input, Label } from '@/components/ui/input';
import { cn } from '@/lib/utils';

/**
 * Accessible form field: label ↔ control, error linked via aria-describedby and announced (role="alert").
 * `children` receives the aria props to spread on the control.
 */
export function FormField({ id, label, error, hint, className, labelAside, children }: {
  id: string; label: React.ReactNode; error?: string; hint?: React.ReactNode; className?: string; labelAside?: React.ReactNode;
  children: (aria: { id: string; 'aria-invalid': boolean | undefined; 'aria-describedby': string | undefined }) => React.ReactNode;
}) {
  const errId = `${id}-error`;
  const hintId = `${id}-hint`;
  const describedBy = [error ? errId : null, hint ? hintId : null].filter(Boolean).join(' ') || undefined;
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor={id}>{label}</Label>
        {labelAside}
      </div>
      {children({ id, 'aria-invalid': error ? true : undefined, 'aria-describedby': describedBy })}
      {hint && !error ? <div id={hintId} className="t-caption text-text-muted">{hint}</div> : null}
      <p id={errId} className={cn('t-caption text-danger', !error && 'sr-only')} role="alert" aria-live="polite">{error ?? ''}</p>
    </div>
  );
}

/** Password input with a show/hide toggle. */
export const PasswordInput = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(({ className, ...props }, ref) => {
  const t = useTranslations('auth.fields');
  const [show, setShow] = React.useState(false);
  return (
    <div className="relative">
      <Input ref={ref} type={show ? 'text' : 'password'} className={cn('pe-11', className)} {...props} />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        className="absolute inset-y-0 end-0 grid w-11 place-items-center rounded-md text-text-muted hover:text-text focus-visible:outline-2 focus-visible:outline-ultra"
        aria-label={show ? t('hidePassword') : t('showPassword')}
        aria-pressed={show}
      >
        {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
});
PasswordInput.displayName = 'PasswordInput';
