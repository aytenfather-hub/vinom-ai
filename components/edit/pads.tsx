'use client';
import * as React from 'react';
import { Sun } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * 2-D point control (light direction, focus point). Values are physical image coordinates 0–1
 * (left→right, top→bottom), so the pad itself is always laid out LTR — it mirrors the picture, not the UI.
 * Drag with pointer, or focus and use the arrow keys (Shift = bigger step).
 */
export function PointPad({ x, y, onChange, label, valueText, className, children, handle, testId }: {
  x: number; y: number; onChange: (x: number, y: number) => void; label: string; valueText?: string; className?: string;
  children?: React.ReactNode; handle?: React.ReactNode; testId?: string;
}) {
  const ref = React.useRef<HTMLDivElement>(null);
  const drag = React.useRef(false);
  const set = (cx: number, cy: number) => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    onChange(Math.max(0, Math.min(1, (cx - r.left) / r.width)), Math.max(0, Math.min(1, (cy - r.top) / r.height)));
  };
  const onKey = (e: React.KeyboardEvent) => {
    const s = e.shiftKey ? 0.1 : 0.02;
    const k: Record<string, [number, number]> = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] };
    const d = k[e.key];
    if (e.key === 'Home') { e.preventDefault(); onChange(0.5, 0.5); return; }
    if (!d) return;
    e.preventDefault();
    onChange(Math.max(0, Math.min(1, x + d[0])), Math.max(0, Math.min(1, y + d[1])));
  };
  return (
    <div
      ref={ref}
      dir="ltr"
      className={cn('relative touch-none select-none', className)}
      onPointerDown={(e) => { drag.current = true; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); set(e.clientX, e.clientY); }}
      onPointerMove={(e) => { if (drag.current) set(e.clientX, e.clientY); }}
      onPointerUp={() => { drag.current = false; }}
      onPointerCancel={() => { drag.current = false; }}
      data-testid={testId}
    >
      {children}
      <div
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(x * 100)}
        aria-valuetext={valueText ?? `${Math.round(x * 100)}%, ${Math.round(y * 100)}%`}
        onKeyDown={onKey}
        className="absolute grid -translate-x-1/2 -translate-y-1/2 cursor-grab place-items-center rounded-full outline-none focus-visible:ring-4 focus-visible:ring-ultra"
        style={{ left: `${x * 100}%`, top: `${y * 100}%` }}
      >
        {handle ?? <span className="block size-6 rounded-full border-2 border-ink bg-text shadow-pop" />}
      </div>
    </div>
  );
}

/** Light-direction pad: a dimmed sphere lit from the chosen point. */
export function LightPad({ x, y, onChange, label, valueText }: { x: number; y: number; onChange: (x: number, y: number) => void; label: string; valueText?: string }) {
  return (
    <PointPad
      x={x} y={y} onChange={onChange} label={label} valueText={valueText}
      className="mx-auto aspect-square w-full max-w-[220px] rounded-md border border-line bg-surface-3"
      testId="light-pad"
      handle={<span className="grid size-9 place-items-center rounded-full border-2 border-ink bg-text text-ink shadow-pop"><Sun className="size-4" /></span>}
    >
      <div
        aria-hidden
        className="absolute inset-[18%] rounded-full"
        style={{ background: `radial-gradient(circle at ${x * 100}% ${y * 100}%, var(--bone) 0%, var(--surface-2) 55%, var(--surface-1) 100%)` }}
      />
      <div aria-hidden className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
        {Array.from({ length: 9 }).map((_, i) => <span key={i} className="border-[0.5px] border-line/40" />)}
      </div>
    </PointPad>
  );
}
