'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Field, Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

/** Small dialog with one text field (create / rename folder, etc.). */
export function NameDialog({ open, onOpenChange, title, description, label, placeholder, initial = '', submitLabel, onSubmit, pending, error, maxLength = 60, testId }: {
  open: boolean; onOpenChange: (v: boolean) => void; title: string; description?: string; label: string; placeholder?: string; initial?: string;
  submitLabel: string; onSubmit: (value: string) => void; pending?: boolean; error?: string | null; maxLength?: number; testId?: string;
}) {
  const tc = useTranslations('common');
  const [value, setValue] = React.useState(initial);
  const id = React.useId();
  React.useEffect(() => { if (open) setValue(initial); }, [open, initial]);
  const trimmed = value.trim();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm" data-testid={testId}>
        <form onSubmit={(e) => { e.preventDefault(); if (trimmed) onSubmit(trimmed); }}>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            {description ? <DialogDescription>{description}</DialogDescription> : <DialogDescription className="sr-only">{title}</DialogDescription>}
          </DialogHeader>
          <DialogBody>
            <Field label={label} htmlFor={id} error={error ?? undefined}>
              <Input id={id} value={value} onChange={(e) => setValue(e.target.value)} placeholder={placeholder} maxLength={maxLength} autoFocus aria-invalid={!!error || undefined} data-testid={testId ? `${testId}-input` : undefined} />
            </Field>
          </DialogBody>
          <DialogFooter>
            <Button variant="ghost" onClick={() => onOpenChange(false)}>{tc('cancel')}</Button>
            <Button type="submit" variant="secondary" className="border-transparent bg-text text-ink hover:bg-text hover:opacity-90" disabled={!trimmed || pending || trimmed === initial.trim()} data-testid={testId ? `${testId}-submit` : undefined}>{submitLabel}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
