'use client';
import * as React from 'react';
import { Switch as S, Slider as Sl, Checkbox as C, RadioGroup as R, Select as Se, Progress as Pr } from 'radix-ui';
import { Check, ChevronDown } from 'lucide-react';
import { motion } from 'motion/react';
import { cn } from '@/lib/utils';
import { spring } from '@/lib/motion';

export function Switch({ className, ...props }: React.ComponentProps<typeof S.Root>) {
  return (
    <S.Root className={cn('peer relative inline-flex h-6 w-10 shrink-0 items-center rounded-full border border-line bg-surface-3 transition-colors data-[state=checked]:border-transparent data-[state=checked]:bg-ember focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ultra disabled:opacity-50', className)} {...props}>
      <S.Thumb className="block size-[18px] translate-x-[2px] rounded-full bg-text-muted shadow transition-transform duration-150 data-[state=checked]:translate-x-[18px] data-[state=checked]:bg-bone rtl:-translate-x-[2px] rtl:data-[state=checked]:-translate-x-[18px]" />
    </S.Root>
  );
}

export function Slider({ className, ...props }: React.ComponentProps<typeof Sl.Root>) {
  return (
    <Sl.Root className={cn('relative flex h-6 w-full touch-none select-none items-center', className)} {...props}>
      <Sl.Track className="relative h-1.5 grow overflow-hidden rounded-full bg-surface-3">
        <Sl.Range className="absolute h-full bg-text" />
      </Sl.Track>
      {(props.value ?? props.defaultValue ?? [0]).map((_, i) => (
        <Sl.Thumb key={i} className="block size-5 rounded-full border-2 border-ink bg-text shadow focus-visible:outline-2 focus-visible:outline-ultra" aria-label={props['aria-label']} />
      ))}
    </Sl.Root>
  );
}

export function Checkbox({ className, ...props }: React.ComponentProps<typeof C.Root>) {
  return (
    <C.Root className={cn('grid size-5 shrink-0 place-items-center rounded-[6px] border border-line bg-surface-2 data-[state=checked]:border-text data-[state=checked]:bg-text', className)} {...props}>
      <C.Indicator><Check className="size-3.5 text-ink" strokeWidth={3} /></C.Indicator>
    </C.Root>
  );
}

export const RadioGroup = R.Root;
export function RadioItem({ className, ...props }: React.ComponentProps<typeof R.Item>) {
  return (
    <R.Item className={cn('grid size-5 place-items-center rounded-full border border-line bg-surface-2 data-[state=checked]:border-text', className)} {...props}>
      <R.Indicator className="block size-2.5 rounded-full bg-text" />
    </R.Item>
  );
}

/** Native-feeling select built on Radix Select. options: [{value,label}] */
export function Select({ value, onValueChange, options, className, placeholder, ariaLabel, disabled }: {
  value?: string; onValueChange: (v: string) => void; options: { value: string; label: React.ReactNode; disabled?: boolean }[]; className?: string; placeholder?: string; ariaLabel?: string; disabled?: boolean;
}) {
  return (
    <Se.Root value={value} onValueChange={onValueChange} disabled={disabled}>
      <Se.Trigger aria-label={ariaLabel} className={cn('inline-flex h-10 w-full items-center justify-between gap-2 rounded-md border border-line bg-surface-2 px-3 t-label text-text outline-none focus:border-ultra data-[placeholder]:text-text-muted', className)}>
        <Se.Value placeholder={placeholder} />
        <Se.Icon><ChevronDown className="size-4 text-text-muted" /></Se.Icon>
      </Se.Trigger>
      <Se.Portal>
        <Se.Content position="popper" sideOffset={6} className="z-50 max-h-[min(360px,var(--radix-select-content-available-height))] min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-md border border-line bg-surface-3 shadow-pop">
          <Se.Viewport className="p-1">
            {options.map((o) => (
              <Se.Item key={o.value} value={o.value} disabled={o.disabled} className="relative flex h-9 cursor-pointer select-none items-center rounded-sm ps-7 pe-3 t-label text-text outline-none data-[disabled]:opacity-40 data-[highlighted]:bg-surface-2">
                <Se.ItemIndicator className="absolute start-2"><Check className="size-3.5" /></Se.ItemIndicator>
                <Se.ItemText>{o.label}</Se.ItemText>
              </Se.Item>
            ))}
          </Se.Viewport>
        </Se.Content>
      </Se.Portal>
    </Se.Root>
  );
}

/**
 * Segmented control (chips). Selected = surface-3 + text; uses a shared layoutId pill so the
 * selection slides (direction-agnostic, works in RTL).
 */
export function Segmented<T extends string | number>({ value, onChange, options, className, size = 'md', ariaLabel, layoutId }: {
  value: T; onChange: (v: T) => void; options: { value: T; label: React.ReactNode; disabled?: boolean; title?: string }[]; className?: string; size?: 'sm' | 'md'; ariaLabel?: string; layoutId?: string;
}) {
  const id = React.useId();
  return (
    <div role="radiogroup" aria-label={ariaLabel} className={cn('inline-flex flex-wrap gap-1 rounded-md bg-surface-2 p-1', className)}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={o.disabled}
            title={o.title}
            onClick={() => onChange(o.value)}
            className={cn('relative rounded-sm px-2.5 t-label transition-colors disabled:opacity-40', size === 'sm' ? 'h-7 text-[12px]' : 'h-8', active ? 'text-text' : 'text-text-muted hover:text-text')}
          >
            {active && <motion.span layoutId={layoutId ?? `seg-${id}`} transition={spring} className="absolute inset-0 rounded-sm bg-surface-3" />}
            <span className="relative z-10 inline-flex items-center gap-1">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function Progress({ value, className, tone = 'ember' }: { value: number; className?: string; tone?: 'ember' | 'text' | 'ultra' }) {
  return (
    <Pr.Root value={value} className={cn('relative h-1.5 w-full overflow-hidden rounded-full bg-surface-3', className)}>
      <Pr.Indicator className={cn('h-full w-full origin-left transition-transform duration-500 ease-[var(--ease-brand)] rtl:origin-right', tone === 'ember' ? 'bg-ember' : tone === 'ultra' ? 'bg-ultra' : 'bg-text')} style={{ transform: `scaleX(${Math.max(0, Math.min(100, value)) / 100})` }} />
    </Pr.Root>
  );
}
