'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { ChevronsLeftRight } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Before / after comparison. Draggable handle (mouse, touch, pen), keyboard accessible
 * (←/→ 2%, Shift ×5, Home/End, PageUp/PageDown) and RTL-aware: "before" always sits on the
 * inline-start side, so in Arabic it is on the right and the arrow keys follow the visual direction.
 */
export function CompareSlider({ before, after, ratio, initial = 50, className, beforeLabel, afterLabel, testId = 'compare-slider' }: {
  before: React.ReactNode; after: React.ReactNode; ratio?: number; initial?: number; className?: string; beforeLabel?: string; afterLabel?: string; testId?: string;
}) {
  const t = useTranslations('edit');
  const rtl = useLocale() === 'ar';
  const [pos, setPos] = React.useState(initial);
  const ref = React.useRef<HTMLDivElement>(null);
  const dragging = React.useRef(false);

  const fromClientX = (x: number) => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const p = rtl ? (r.right - x) / r.width : (x - r.left) / r.width;
    setPos(Math.max(0, Math.min(100, p * 100)));
  };
  const onKey = (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 10 : 2;
    // visual direction: in RTL "right" means toward the start edge (smaller value)
    const right = rtl ? -step : step;
    let next: number | null = null;
    if (e.key === 'ArrowRight') next = pos + right;
    else if (e.key === 'ArrowLeft') next = pos - right;
    else if (e.key === 'ArrowUp' || e.key === 'PageUp') next = pos + step * (e.key === 'PageUp' ? 5 : 1);
    else if (e.key === 'ArrowDown' || e.key === 'PageDown') next = pos - step * (e.key === 'PageDown' ? 5 : 1);
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = 100;
    if (next !== null) { e.preventDefault(); setPos(Math.max(0, Math.min(100, next))); }
  };

  // before layer is clipped to [start, pos]
  const clip = rtl ? `inset(0 0 0 ${100 - pos}%)` : `inset(0 ${100 - pos}% 0 0)`;

  return (
    <div
      ref={ref}
      className={cn('relative w-full touch-none select-none overflow-hidden rounded-md bg-surface-2', className)}
      style={ratio ? { aspectRatio: String(ratio) } : undefined}
      onPointerDown={(e) => { dragging.current = true; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); fromClientX(e.clientX); }}
      onPointerMove={(e) => { if (dragging.current) fromClientX(e.clientX); }}
      onPointerUp={() => { dragging.current = false; }}
      onPointerCancel={() => { dragging.current = false; }}
      data-testid={testId}
    >
      <div className="absolute inset-0">{after}</div>
      <div className="absolute inset-0" style={{ clipPath: clip }} aria-hidden>{before}</div>

      <span className="pointer-events-none absolute start-2 top-2 rounded-[6px] bg-scrim px-2 py-1 text-[11px] font-semibold text-bone backdrop-blur" style={{ opacity: pos > 12 ? 1 : 0 }}>{beforeLabel ?? t('compare.before')}</span>
      <span className="pointer-events-none absolute end-2 top-2 rounded-[6px] bg-scrim px-2 py-1 text-[11px] font-semibold text-bone backdrop-blur" style={{ opacity: pos < 88 ? 1 : 0 }}>{afterLabel ?? t('compare.after')}</span>

      <div className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-bone rtl:translate-x-1/2" style={{ insetInlineStart: `${pos}%` }} aria-hidden />
      <div
        role="slider"
        tabIndex={0}
        aria-label={t('compare.label')}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(pos)}
        aria-valuetext={t('compare.valueText', { n: Math.round(pos) })}
        onKeyDown={onKey}
        className="absolute top-1/2 grid size-10 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize place-items-center rounded-full border-2 border-ink bg-text text-ink shadow-pop outline-none focus-visible:ring-4 focus-visible:ring-ultra rtl:translate-x-1/2"
        style={{ insetInlineStart: `${pos}%` }}
        data-testid={`${testId}-handle`}
      >
        <ChevronsLeftRight className="size-5" />
      </div>
    </div>
  );
}
