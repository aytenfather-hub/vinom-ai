'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { Pause, Play } from 'lucide-react';
import { cn, fmtDuration, hashStr } from '@/lib/utils';

/** Deterministic pseudo-waveform (no decoding needed — keeps the demo light). */
export function waveBars(seed: string, n: number) {
  let h = hashStr(seed) || 1;
  return Array.from({ length: n }, (_, i) => {
    h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
    const r = (h % 1000) / 1000;
    const env = Math.sin((i / n) * Math.PI) * 0.55 + 0.45;
    return Math.max(0.12, Math.min(1, env * (0.35 + r * 0.75)));
  });
}

/** Only one player plays at a time across the page. */
const ACTIVE = new Set<HTMLAudioElement>();
export function claim(a: HTMLAudioElement) { ACTIVE.forEach((x) => { if (x !== a) x.pause(); }); ACTIVE.add(a); }

/**
 * Waveform-style audio player: play/pause, click/drag or arrow keys to seek, elapsed / total in mono.
 * Timelines stay LTR in Arabic too (like every media player), the surrounding UI mirrors.
 */
export function WaveformPlayer({ src, seed, duration: durHint, bars = 56, size = 'md', playbackRate = 1, className, label, testId = 'waveform-player' }: {
  src: string; seed: string; duration?: number; bars?: number; size?: 'sm' | 'md'; playbackRate?: number; className?: string; label?: string; testId?: string;
}) {
  const t = useTranslations('audio');
  const ref = React.useRef<HTMLAudioElement>(null);
  const waveRef = React.useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = React.useState(false);
  const [time, setTime] = React.useState(0);
  const [dur, setDur] = React.useState(durHint ?? 0);
  const heights = React.useMemo(() => waveBars(seed, bars), [seed, bars]);
  const progress = dur ? Math.min(1, time / dur) : 0;

  React.useEffect(() => {
    const a = ref.current;
    if (!a) return;
    const onTime = () => setTime(a.currentTime);
    const onMeta = () => { if (Number.isFinite(a.duration)) setDur(a.duration); };
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    const onEnd = () => { setPlaying(false); setTime(0); };
    a.addEventListener('timeupdate', onTime); a.addEventListener('loadedmetadata', onMeta);
    a.addEventListener('play', onPlay); a.addEventListener('pause', onPause); a.addEventListener('ended', onEnd);
    return () => {
      a.pause(); ACTIVE.delete(a);
      a.removeEventListener('timeupdate', onTime); a.removeEventListener('loadedmetadata', onMeta);
      a.removeEventListener('play', onPlay); a.removeEventListener('pause', onPause); a.removeEventListener('ended', onEnd);
    };
  }, [src]);

  React.useEffect(() => { if (ref.current) { ref.current.playbackRate = playbackRate; (ref.current as HTMLAudioElement & { preservesPitch?: boolean }).preservesPitch = false; } }, [playbackRate]);

  const toggle = () => {
    const a = ref.current;
    if (!a) return;
    if (a.paused) { claim(a); a.playbackRate = playbackRate; a.play().catch(() => setPlaying(false)); } else a.pause();
  };
  const seekTo = (frac: number) => {
    const a = ref.current;
    if (!a || !dur) return;
    a.currentTime = Math.max(0, Math.min(dur, frac * dur));
    setTime(a.currentTime);
  };
  const onPointer = (e: React.PointerEvent) => {
    const r = waveRef.current?.getBoundingClientRect();
    if (!r) return;
    seekTo((e.clientX - r.left) / r.width);
  };

  const sm = size === 'sm';
  return (
    <div className={cn('flex items-center gap-3', className)} dir="ltr" data-testid={testId}>
      <audio ref={ref} src={src} preload="metadata" />
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? t('player.pause') : t('player.play')}
        aria-pressed={playing}
        className={cn('grid shrink-0 place-items-center rounded-full bg-text text-ink transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ultra', sm ? 'size-10' : 'size-12')}
        data-testid={`${testId}-toggle`}
      >
        {playing ? <Pause className={cn('fill-current', sm ? 'size-4' : 'size-5')} /> : <Play className={cn('fill-current', sm ? 'size-4' : 'size-5', 'translate-x-px')} />}
      </button>
      <div className="min-w-0 flex-1">
        <div
          ref={waveRef}
          role="slider"
          tabIndex={0}
          aria-label={label ?? t('player.seek')}
          aria-valuemin={0}
          aria-valuemax={Math.round(dur)}
          aria-valuenow={Math.round(time)}
          aria-valuetext={`${fmtDuration(time)} / ${fmtDuration(dur)}`}
          onPointerDown={(e) => { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); onPointer(e); }}
          onPointerMove={(e) => { if (e.buttons) onPointer(e); }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight') { e.preventDefault(); seekTo((time + 2) / (dur || 1)); }
            else if (e.key === 'ArrowLeft') { e.preventDefault(); seekTo((time - 2) / (dur || 1)); }
            else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); toggle(); }
          }}
          className={cn('flex w-full cursor-pointer touch-none items-center gap-[2px] rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ultra', sm ? 'h-8' : 'h-12')}
        >
          {heights.map((h, i) => (
            <span key={i} className={cn('min-w-0 flex-1 rounded-full transition-colors', i / heights.length < progress ? 'bg-text' : 'bg-surface-3')} style={{ height: `${h * 100}%` }} />
          ))}
        </div>
        {!sm && (
          <div className="mt-1 flex justify-between font-mono text-[11px] text-text-muted">
            <span>{fmtDuration(time)}</span><span>{fmtDuration(dur)}</span>
          </div>
        )}
      </div>
    </div>
  );
}
