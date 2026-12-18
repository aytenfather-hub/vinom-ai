'use client';
import * as React from 'react';
import { Dialog as D } from 'radix-ui';
import { X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';

export const Dialog = D.Root;
export const DialogTrigger = D.Trigger;
export const DialogClose = D.Close;

export function DialogContent({ className, children, size = 'md', hideClose, ...props }: React.ComponentProps<typeof D.Content> & { size?: 'sm' | 'md' | 'lg' | 'xl' | 'full'; hideClose?: boolean }) {
  const t = useTranslations('common');
  return (
    <D.Portal>
      <D.Overlay className="fixed inset-0 z-50 bg-scrim backdrop-blur-[2px] data-[state=open]:animate-[fade-in_160ms_ease-out] data-[state=closed]:animate-[fade-out_120ms_ease-in]" />
      <D.Content
        className={cn(
          'fixed z-50 flex max-h-[92dvh] flex-col overflow-hidden border border-line bg-surface-1 shadow-pop outline-none',
          'inset-x-0 bottom-0 rounded-t-lg sm:inset-auto sm:left-1/2 sm:top-1/2 sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-lg',
          'data-[state=open]:animate-[dialog-in_240ms_cubic-bezier(.2,.8,.2,1)]',
          size === 'sm' && 'sm:w-[420px]',
          size === 'md' && 'sm:w-[560px]',
          size === 'lg' && 'sm:w-[820px]',
          size === 'xl' && 'sm:w-[1100px]',
          size === 'full' && 'sm:h-[90dvh] sm:w-[94vw]',
          className,
        )}
        {...props}
      >
        {children}
        {!hideClose && (
          <D.Close className="absolute end-3 top-3 grid size-9 place-items-center rounded-md text-text-muted hover:bg-surface-2 hover:text-text" aria-label={t('close')}>
            <X className="size-4" />
          </D.Close>
        )}
      </D.Content>
    </D.Portal>
  );
}
export function DialogHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('flex flex-col gap-1 px-5 pb-3 pt-5 pe-12', className)} {...props} />;
}
export function DialogBody({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('min-h-0 flex-1 overflow-y-auto px-5 pb-5', className)} {...props} />;
}
export function DialogFooter({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('flex flex-wrap items-center justify-end gap-2 border-t border-line px-5 py-3', className)} {...props} />;
}
export function DialogTitle({ className, ...props }: React.ComponentProps<typeof D.Title>) {
  return <D.Title className={cn('text-[18px] font-semibold text-text', className)} {...props} />;
}
export function DialogDescription({ className, ...props }: React.ComponentProps<typeof D.Description>) {
  return <D.Description className={cn('t-body text-text-muted', className)} {...props} />;
}

/** Confirm dialog with optional typed confirmation (e.g. "DELETE"). */
export function ConfirmDialog({ open, onOpenChange, title, description, confirmLabel, cancelLabel, onConfirm, danger, typeToConfirm, pending }: {
  open: boolean; onOpenChange: (v: boolean) => void; title: React.ReactNode; description?: React.ReactNode; confirmLabel: string; cancelLabel: string;
  onConfirm: () => void; danger?: boolean; typeToConfirm?: string; pending?: boolean;
}) {
  const [typed, setTyped] = React.useState('');
  React.useEffect(() => { if (!open) setTyped(''); }, [open]);
  const blocked = !!typeToConfirm && typed !== typeToConfirm;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description ? <DialogDescription>{description}</DialogDescription> : null}
        </DialogHeader>
        {typeToConfirm ? (
          <DialogBody>
            <input aria-label={typeToConfirm} value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={typeToConfirm} className="h-11 w-full rounded-md border border-line bg-surface-2 px-3 font-mono text-text outline-none focus:border-ultra" />
          </DialogBody>
        ) : null}
        <DialogFooter>
          <button type="button" onClick={() => onOpenChange(false)} className="h-10 rounded-md px-4 t-label text-text hover:bg-surface-2">{cancelLabel}</button>
          <button type="button" disabled={blocked || pending} onClick={onConfirm} className={cn('h-10 rounded-md px-4 t-label disabled:opacity-50', danger ? 'border border-line bg-surface-2 text-danger hover:bg-surface-3' : 'bg-text text-ink')}>{confirmLabel}</button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
