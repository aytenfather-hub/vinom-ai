'use client';
import * as React from 'react';
import { DropdownMenu as M, Popover as P, Tooltip as T } from 'radix-ui';
import { cn } from '@/lib/utils';

export const Menu = M.Root;
export const MenuTrigger = M.Trigger;
export const MenuGroup = M.Group;
export const MenuSub = M.Sub;
export const MenuRadioGroup = M.RadioGroup;

const panel = 'z-50 min-w-48 overflow-hidden rounded-md border border-line bg-surface-3 p-1 shadow-pop data-[state=open]:animate-[pop-in_160ms_cubic-bezier(.2,.8,.2,1)]';

export function MenuContent({ className, sideOffset = 6, align = 'end', ...props }: React.ComponentProps<typeof M.Content>) {
  return (
    <M.Portal>
      <M.Content sideOffset={sideOffset} align={align} className={cn(panel, className)} {...props} />
    </M.Portal>
  );
}
export function MenuItem({ className, inset, ...props }: React.ComponentProps<typeof M.Item> & { inset?: boolean }) {
  return <M.Item className={cn('flex h-9 cursor-pointer select-none items-center gap-2.5 rounded-sm px-2.5 t-label text-text outline-none data-[highlighted]:bg-surface-2 data-[disabled]:opacity-50 [&_svg]:size-4 [&_svg]:text-text-muted', inset && 'ps-8', className)} {...props} />;
}
export function MenuRadioItem({ className, children, ...props }: React.ComponentProps<typeof M.RadioItem>) {
  return (
    <M.RadioItem className={cn('flex h-9 cursor-pointer select-none items-center gap-2.5 rounded-sm px-2.5 t-label text-text outline-none data-[highlighted]:bg-surface-2', className)} {...props}>
      <span className="grid size-4 place-items-center"><M.ItemIndicator><span className="block size-1.5 rounded-full bg-ember" /></M.ItemIndicator></span>
      {children}
    </M.RadioItem>
  );
}
export function MenuLabel({ className, ...props }: React.ComponentProps<typeof M.Label>) {
  return <M.Label className={cn('px-2.5 py-1.5 t-caption text-text-muted', className)} {...props} />;
}
export function MenuSeparator({ className }: { className?: string }) {
  return <M.Separator className={cn('my-1 h-px bg-line', className)} />;
}
export function MenuSubTrigger({ className, ...props }: React.ComponentProps<typeof M.SubTrigger>) {
  return <M.SubTrigger className={cn('flex h-9 cursor-pointer select-none items-center gap-2.5 rounded-sm px-2.5 t-label text-text outline-none data-[highlighted]:bg-surface-2 data-[state=open]:bg-surface-2 [&_svg]:size-4 [&_svg]:text-text-muted', className)} {...props} />;
}
export function MenuSubContent({ className, ...props }: React.ComponentProps<typeof M.SubContent>) {
  return <M.Portal><M.SubContent className={cn(panel, className)} {...props} /></M.Portal>;
}

export const Popover = P.Root;
export const PopoverTrigger = P.Trigger;
export const PopoverClose = P.Close;
export const PopoverAnchor = P.Anchor;
export function PopoverContent({ className, sideOffset = 8, align = 'start', ...props }: React.ComponentProps<typeof P.Content>) {
  return (
    <P.Portal>
      <P.Content sideOffset={sideOffset} align={align} collisionPadding={12} className={cn('z-50 max-w-[calc(100vw-24px)] rounded-lg border border-line bg-surface-3 p-3 shadow-pop outline-none data-[state=open]:animate-[pop-in_160ms_cubic-bezier(.2,.8,.2,1)]', className)} {...props} />
    </P.Portal>
  );
}

export const TooltipProvider = T.Provider;
export function Tooltip({ content, children, side = 'top' }: { content: React.ReactNode; children: React.ReactNode; side?: 'top' | 'bottom' | 'left' | 'right' }) {
  return (
    <T.Root delayDuration={250}>
      <T.Trigger asChild>{children}</T.Trigger>
      <T.Portal>
        <T.Content side={side} sideOffset={6} className="z-[60] max-w-64 rounded-sm bg-text px-2 py-1 t-caption text-ink shadow-pop data-[state=delayed-open]:animate-[pop-in_120ms_ease-out]">
          {content}
        </T.Content>
      </T.Portal>
    </T.Root>
  );
}
