'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';

/** One brush stroke in normalised coordinates (0–1 of the image box); size is relative to the box width. */
export interface Stroke { size: number; erase?: boolean; points: [number, number][] }

function cssVar(name: string) {
  if (typeof window === 'undefined') return '';
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

function paint(ctx: CanvasRenderingContext2D, strokes: Stroke[], w: number, h: number, color: string) {
  ctx.clearRect(0, 0, w, h);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const s of strokes) {
    ctx.globalCompositeOperation = s.erase ? 'destination-out' : 'source-over';
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = s.size * w;
    const pts = s.points;
    if (pts.length === 1) {
      ctx.beginPath();
      ctx.arc(pts[0][0] * w, pts[0][1] * h, (s.size * w) / 2, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    ctx.beginPath();
    ctx.moveTo(pts[0][0] * w, pts[0][1] * h);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0] * w, pts[i][1] * h);
    ctx.stroke();
  }
  ctx.globalCompositeOperation = 'source-over';
}

/** Renders the strokes as a white-on-transparent mask (used as a CSS mask for the preview) + coverage %. */
export function renderMask(strokes: Stroke[], w = 256, h = 256): { dataUrl: string; coverage: number } {
  if (!strokes.length || typeof document === 'undefined') return { dataUrl: '', coverage: 0 };
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return { dataUrl: '', coverage: 0 };
  paint(ctx, strokes, w, h, 'white');
  const d = ctx.getImageData(0, 0, w, h).data;
  let on = 0;
  for (let i = 3; i < d.length; i += 16) if (d[i] > 10) on++;
  return { dataUrl: c.toDataURL('image/png'), coverage: Math.round((on / (d.length / 16)) * 100) };
}

/**
 * Mask painting layer over an image. Pointer drawing (mouse / touch / pen), brush size from props,
 * eraser mode; undo/clear are handled by the parent (strokes are controlled).
 */
export function BrushCanvas({ strokes, onChange, size, erase, className }: {
  strokes: Stroke[]; onChange: (s: Stroke[]) => void; size: number; erase?: boolean; className?: string;
}) {
  const t = useTranslations('edit');
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const wrapRef = React.useRef<HTMLDivElement>(null);
  const current = React.useRef<Stroke | null>(null);
  const [cursor, setCursor] = React.useState<{ x: number; y: number } | null>(null);
  const [box, setBox] = React.useState({ w: 0, h: 0 });

  // keep the canvas sharp at any size / DPR
  React.useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setBox({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const redraw = React.useCallback((extra?: Stroke | null) => {
    const c = canvasRef.current;
    if (!c || !box.w) return;
    const dpr = window.devicePixelRatio || 1;
    if (c.width !== Math.round(box.w * dpr)) { c.width = Math.round(box.w * dpr); c.height = Math.round(box.h * dpr); }
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    paint(ctx, extra ? [...strokes, extra] : strokes, box.w, box.h, cssVar('--ultra') || 'white');
  }, [strokes, box]);

  React.useEffect(() => { redraw(); }, [redraw]);

  const point = (e: React.PointerEvent): [number, number] => {
    const r = wrapRef.current!.getBoundingClientRect();
    return [Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (e.clientY - r.top) / r.height))];
  };

  return (
    <div
      ref={wrapRef}
      className={cn('absolute inset-0 touch-none', className)}
      style={{ cursor: 'none' }}
      onPointerDown={(e) => {
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        current.current = { size: size / 100, erase, points: [point(e)] };
        redraw(current.current);
      }}
      onPointerMove={(e) => {
        const r = wrapRef.current!.getBoundingClientRect();
        setCursor({ x: e.clientX - r.left, y: e.clientY - r.top });
        if (!current.current) return;
        current.current.points.push(point(e));
        redraw(current.current);
      }}
      onPointerUp={() => {
        if (current.current) onChange([...strokes, current.current]);
        current.current = null;
      }}
      onPointerLeave={() => setCursor(null)}
      role="img"
      aria-label={t('inpaint.canvasLabel')}
      data-testid="brush-canvas"
    >
      <canvas ref={canvasRef} className="absolute inset-0 size-full opacity-60" />
      {cursor ? (
        <span
          aria-hidden
          className="pointer-events-none absolute rounded-full border-2 border-bone"
          style={{ width: (size / 100) * box.w, height: (size / 100) * box.w, left: cursor.x, top: cursor.y, transform: 'translate(-50%, -50%)' }}
        />
      ) : null}
    </div>
  );
}
