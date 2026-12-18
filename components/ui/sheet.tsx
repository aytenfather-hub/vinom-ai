'use client';
import * as React from 'react';
import { Drawer } from 'vaul';
import { cn } from '@/lib/utils';

/**
 * Bottom sheet (mobile). Used by the studio settings panel on < lg screens.
 * Uses vaul (drag to dismiss, snap points).
 */
export function BottomSheet({ open, onOpenChange, children, title, className, snapPoints }: {
  open: boolean; onOpenChange: (v: boolean) => void; children: React.ReactNode; title: string; className?: string; snapPoints?: (number | string)[];
}) {
  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange} snapPoints={snapPoints} shouldScaleBackground={false}>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-50 bg-scrim" />
        <Drawer.Content className={cn('fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] flex-col rounded-t-lg border-t border-line bg-surface-1 outline-none', className)}>
          <div className="mx-auto mt-2.5 h-1.5 w-10 shrink-0 rounded-full bg-surface-3" aria-hidden />
          <Drawer.Title className="sr-only">{title}</Drawer.Title>
          <Drawer.Description className="sr-only">{title}</Drawer.Description>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[env(safe-area-inset-bottom)]">{children}</div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}

/** Side drawer (mobile nav, details panels). side = 'start' | 'end' respects RTL. */
export function SideSheet({ open, onOpenChange, children, title, side = 'end', className }: {
  open: boolean; onOpenChange: (v: boolean) => void; children: React.ReactNode; title: string; side?: 'start' | 'end'; className?: string;
}) {
  const [dir, setDir] = React.useState<'ltr' | 'rtl'>('ltr');
  React.useEffect(() => setDir(document.documentElement.dir === 'rtl' ? 'rtl' : 'ltr'), []);
  const physical = (side === 'end') === (dir === 'ltr') ? 'right' : 'left';
  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange} direction={physical}>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-50 bg-scrim" />
        <Drawer.Content className={cn('fixed inset-y-0 z-50 flex w-[min(88vw,380px)] flex-col border-line bg-surface-1 outline-none', physical === 'right' ? 'right-0 border-l' : 'left-0 border-r', className)}>
          <Drawer.Title className="sr-only">{title}</Drawer.Title>
          <Drawer.Description className="sr-only">{title}</Drawer.Description>
          <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
