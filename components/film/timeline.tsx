'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { AlertTriangle, Check, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { fmtClock } from './sequence-player';

export interface TimelineClip { id: string; label: string; duration: number; sceneIndex: number; thumb?: string | null; status: 'none' | 'active' | 'done' | 'failed'; progress?: number }

/**
 * Bottom timeline: one clip per shot, width proportional to its duration, scene bands, playhead, click/drag to seek.
 * The time axis always runs left→right (like any video scrubber), also in Arabic.
 */
export function FilmTimeline({ clips, time, onSeek, selected, onSelect }: {
  clips: TimelineClip[]; time: number; onSeek: (t: number) => void; selected: string | null; onSelect: (id: string) => void;
}) {
  const t = useTranslations('film');
  const total = clips.reduce((n, c) => n + c.duration, 0);
  const trackRef = React.useRef<HTMLDivElement>(null);
  const dragging = React.useRef(false);
  const seekAt = (clientX: number) => {
    const el = trackRef.current;
    if (!el || !total) return;
    const r = el.getBoundingClientRect();
    onSeek(Math.max(0, Math.min(total, ((clientX - r.left) / r.width) * total)));
  };
  const ticks = total > 0 ? Array.from({ length: Math.floor(total / 5) + 1 }, (_, i) => i * 5) : [];
  return (
    <section className="rounded-lg border border-line bg-surface-1 p-3" aria-label={t('timeline.title')} data-testid="film-timeline">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="t-label text-text-muted">{t('timeline.title')}</h2>
        <span className="font-mono text-[12px] text-text-muted" dir="ltr">{fmtClock(time)} / {fmtClock(total)}</span>
      </div>
      {clips.length === 0 ? (
        <p className="py-4 text-center t-caption text-text-muted">{t('timeline.empty')}</p>
      ) : (
        <div className="no-scrollbar overflow-x-auto" dir="ltr">
          <div className="relative min-w-[560px] select-none">
            <div className="relative mb-1 h-4">
              {ticks.map((s) => (
                <span key={s} className="absolute top-0 -translate-x-1/2 font-mono text-[10px] text-text-muted first:translate-x-0" style={{ left: `${(s / total) * 100}%` }}>{fmtClock(s)}</span>
              ))}
            </div>
            <div
              ref={trackRef}
              className="relative flex h-16 cursor-pointer gap-0.5"
              onPointerDown={(e) => { dragging.current = true; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); seekAt(e.clientX); }}
              onPointerMove={(e) => { if (dragging.current) seekAt(e.clientX); }}
              onPointerUp={() => { dragging.current = false; }}
              role="slider"
              aria-label={t('timeline.playhead')}
              aria-valuemin={0}
              aria-valuemax={Math.round(total)}
              aria-valuenow={Math.round(time)}
              tabIndex={0}
              onKeyDown={(e) => { if (e.key === 'ArrowRight') onSeek(Math.min(total, time + 1)); if (e.key === 'ArrowLeft') onSeek(Math.max(0, time - 1)); }}
            >
              {clips.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => onSelect(c.id)}
                  className={cn('relative min-w-0 overflow-hidden rounded-sm border text-start transition-colors', selected === c.id ? 'border-text' : 'border-line', c.sceneIndex % 2 ? 'bg-surface-3' : 'bg-surface-2')}
                  style={{ flexGrow: c.duration, flexBasis: 0 }}
                  aria-label={t('timeline.clip', { label: c.label, s: c.duration })}
                  data-testid="timeline-clip"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {c.thumb ? <img src={c.thumb} alt="" className="absolute inset-0 size-full object-cover opacity-60" /> : null}
                  <span className="relative flex h-full flex-col justify-between p-1">
                    <span className="flex items-center gap-1">
                      <span className="rounded-[4px] bg-scrim px-1 font-mono text-[10px] text-bone">{c.label}</span>
                      {c.status === 'done' && <Check className="size-3 text-success" />}
                      {c.status === 'active' && <Loader2 className="size-3 animate-spin text-bone" />}
                      {c.status === 'failed' && <AlertTriangle className="size-3 text-danger" />}
                    </span>
                    <span className="self-end rounded-[4px] bg-scrim px-1 font-mono text-[10px] text-bone">{c.duration}s</span>
                  </span>
                  {c.status === 'active' && <span className="absolute inset-x-0 bottom-0 h-0.5 origin-left bg-ember" style={{ transform: `scaleX(${(c.progress ?? 0) / 100})` }} />}
                </button>
              ))}
              <span className="pointer-events-none absolute -inset-y-1 w-0.5 -translate-x-1/2 rounded-full bg-text" style={{ left: `${total ? (Math.min(time, total) / total) * 100 : 0}%` }} data-testid="playhead" aria-hidden>
                <span className="absolute -top-1 left-1/2 size-2.5 -translate-x-1/2 rotate-45 bg-text" />
              </span>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
