'use client';
/**
 * film.camera_combo · up to three camera moves in one shot, each chip with a small drawn preview of the move
 * (SVG + CSS, no generation, no cost). The preview plays on hover, focus and when the move is picked, and never
 * under prefers-reduced-motion (the words still say what the move is).
 */
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { MAX_MOVES, toggleMove } from '@/lib/film-camera';
import { CAMERA_MOVES, type CameraMove } from './types';

/** which layer moves: the whole picture, the subject, or the background behind a still subject */
const ANIM: Record<CameraMove, { layer: 'scene' | 'bg' | 'subject'; name: string }> = {
  static: { layer: 'scene', name: '' },
  'dolly-in': { layer: 'scene', name: 'cm-in' },
  'push-in': { layer: 'scene', name: 'cm-in' },
  'dolly-out': { layer: 'scene', name: 'cm-out' },
  zoom: { layer: 'scene', name: 'cm-zoom' },
  'crash-zoom': { layer: 'scene', name: 'cm-crash' },
  'dolly-zoom': { layer: 'bg', name: 'cm-vertigo' },
  orbit: { layer: 'bg', name: 'cm-orbit' },
  tracking: { layer: 'bg', name: 'cm-track' },
  'pan-left': { layer: 'scene', name: 'cm-pan-l' },
  'pan-right': { layer: 'scene', name: 'cm-pan-r' },
  'truck-left': { layer: 'scene', name: 'cm-pan-l' },
  'truck-right': { layer: 'scene', name: 'cm-pan-r' },
  'whip-pan': { layer: 'scene', name: 'cm-whip' },
  'tilt-up': { layer: 'scene', name: 'cm-tilt-u' },
  'tilt-down': { layer: 'scene', name: 'cm-tilt-d' },
  crane: { layer: 'scene', name: 'cm-crane' },
  overhead: { layer: 'scene', name: 'cm-over' },
  handheld: { layer: 'scene', name: 'cm-shake' },
  fpv: { layer: 'scene', name: 'cm-fpv' },
};

const CSS = `
.cm-l{transform-box:view-box;transform-origin:28px 18px;animation-duration:2.4s;animation-iteration-count:infinite;animation-direction:alternate;animation-timing-function:ease-in-out;animation-play-state:paused}
.cm-chip:hover .cm-l,.cm-chip:focus-visible .cm-l,.cm-chip[aria-pressed=true] .cm-l{animation-play-state:running}
@keyframes cm-in{to{transform:scale(1.5)}}
@keyframes cm-out{from{transform:scale(1.5)}to{transform:scale(1)}}
@keyframes cm-zoom{0%{transform:scale(1)}100%{transform:scale(1.9)}}
@keyframes cm-crash{0%,30%{transform:scale(1)}45%,100%{transform:scale(2.2)}}
@keyframes cm-vertigo{from{transform:scale(1.5)}to{transform:scale(.9)}}
@keyframes cm-orbit{from{transform:translateX(12px) scaleX(.9)}to{transform:translateX(-12px) scaleX(.9)}}
@keyframes cm-track{from{transform:translateX(10px)}to{transform:translateX(-10px)}}
@keyframes cm-pan-l{to{transform:translateX(12px)}}
@keyframes cm-pan-r{to{transform:translateX(-12px)}}
@keyframes cm-whip{0%,40%{transform:translateX(0)}55%,100%{transform:translateX(-46px)}}
@keyframes cm-tilt-u{to{transform:translateY(10px)}}
@keyframes cm-tilt-d{to{transform:translateY(-10px)}}
@keyframes cm-crane{to{transform:translateY(9px) scale(.8)}}
@keyframes cm-over{to{transform:scaleY(.55) translateY(-2px)}}
@keyframes cm-shake{0%{transform:translate(0,0)}20%{transform:translate(1px,-1px) rotate(.6deg)}40%{transform:translate(-1px,1px)}60%{transform:translate(1px,1px) rotate(-.6deg)}80%{transform:translate(-1px,0)}100%{transform:translate(0,-1px)}}
@keyframes cm-fpv{from{transform:scale(1) rotate(-6deg)}to{transform:scale(1.6) rotate(6deg)}}
@media (prefers-reduced-motion:reduce){.cm-l{animation:none!important}}
`;

export function CameraPreview({ move, className }: { move: CameraMove; className?: string }) {
  const a = ANIM[move];
  const anim = (layer: 'scene' | 'bg' | 'subject') => (a.layer === layer && a.name ? { className: 'cm-l', style: { animationName: a.name } } : {});
  return (
    <svg viewBox="0 0 56 36" className={cn('h-9 w-14 shrink-0 overflow-hidden rounded-[5px] bg-surface-3', className)} aria-hidden focusable="false">
      <g {...anim('scene')}>
        <g {...anim('bg')}>
          <rect x="-20" y="22" width="96" height="16" className="fill-current opacity-15" />
          <path d="M-20 22 L6 9 L18 17 L31 6 L46 16 L76 22 Z" className="fill-current opacity-25" />
          <circle cx="45" cy="8" r="2.4" className="fill-current opacity-40" />
        </g>
        <g {...anim('subject')}>
          <circle cx="28" cy="14" r="3.2" className="fill-current" />
          <path d="M23.5 27 Q28 16.5 32.5 27 Z" className="fill-current" />
        </g>
      </g>
      {move === 'static' && <rect x="2" y="2" width="52" height="32" rx="3" className="fill-none stroke-current opacity-40" strokeDasharray="2 2" />}
    </svg>
  );
}

export function CameraCombo({ value, onChange }: { value: CameraMove[]; onChange: (v: CameraMove[]) => void }) {
  const t = useTranslations('film');
  const picked = value.filter((m): m is Exclude<CameraMove, 'static'> => m !== 'static');
  const tap = (m: CameraMove) => {
    const r = toggleMove(value, m);
    if (r.ok) return onChange(r.moves);
    if (r.reason === 'max') toast.info(t('combo.max', { n: MAX_MOVES }));
    else toast.info(t('combo.clash', { a: t(`camera.${m}`), b: t(`camera.${r.with!}`) }));
  };
  return (
    <div className="space-y-2" data-testid="camera-combo">
      <style>{CSS}</style>
      <div className="flex items-center justify-between gap-2">
        <span className="t-label text-text-muted">{t('inspector.camera')}</span>
        <span className="font-mono text-[11px] text-text-muted" aria-live="polite">{t('combo.count', { n: picked.length, max: MAX_MOVES })}</span>
      </div>
      <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4" role="group" aria-label={t('inspector.camera')}>
        {CAMERA_MOVES.map((m) => {
          const on = value.includes(m);
          const order = m === 'static' ? -1 : picked.indexOf(m);
          return (
            <button key={m} type="button" aria-pressed={on} onClick={() => tap(m)} data-testid={`cam-${m}`}
              className={cn('cm-chip relative flex min-h-[64px] flex-col items-center justify-center gap-1 rounded-sm border px-1 py-1.5 text-center t-caption transition-colors',
                on ? 'border-text/50 bg-surface-3 text-text' : 'border-line text-text-muted hover:bg-surface-3 hover:text-text')}>
              <CameraPreview move={m} />
              <span className="leading-tight">{t(`camera.${m}`)}</span>
              {order >= 0 && <span className="absolute end-1 top-1 grid size-4 place-items-center rounded-full bg-text font-mono text-[10px] text-ink">{order + 1}</span>}
            </button>
          );
        })}
      </div>
      <p className="t-caption text-text-muted">{picked.length > 1 ? t('combo.together', { list: picked.map((m) => t(`camera.${m}`)).join(' + ') }) : t('combo.hint', { n: MAX_MOVES })}</p>
    </div>
  );
}
