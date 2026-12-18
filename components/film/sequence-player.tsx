'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { GenArt } from '@/components/media/gen-art';
import { cn } from '@/lib/utils';

export interface SeqClip { id: string; duration: number; video?: string | null; poster?: string | null; seed: string; label?: string }

export const fmtClock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function clipAt(clips: SeqClip[], time: number) {
  let acc = 0;
  for (let i = 0; i < clips.length; i++) {
    if (time < acc + clips[i].duration || i === clips.length - 1) return { index: i, offset: Math.max(0, time - acc), start: acc };
    acc += clips[i].duration;
  }
  return { index: -1, offset: 0, start: 0 };
}

/**
 * Plays a list of clips back to back (videos where generated, keyframes/stills otherwise).
 * Controlled playhead: parent owns `time` + `playing` so a timeline can stay in sync.
 */
export function SequencePlayer({ clips, time, onTime, playing, onPlayingChange, aspect = '16:9', children, className, controls = true, testId }: {
  clips: SeqClip[]; time: number; onTime: (t: number) => void; playing: boolean; onPlayingChange: (p: boolean) => void;
  aspect?: string; children?: React.ReactNode; className?: string; controls?: boolean; testId?: string;
}) {
  const t = useTranslations('film');
  const total = clips.reduce((n, c) => n + c.duration, 0);
  const { index, offset } = clipAt(clips, time);
  const clip = clips[index];
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const timeRef = React.useRef(time);
  timeRef.current = time;
  const [w, h] = aspect.split(':').map(Number);

  // playback clock
  React.useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      const next = timeRef.current + dt;
      if (next >= total) { onTime(total); onPlayingChange(false); return; }
      onTime(next);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, total, onTime, onPlayingChange]);

  // keep the clip video in step
  React.useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (playing) v.play().catch(() => {});
    else v.pause();
  }, [playing, clip?.id]);
  React.useEffect(() => {
    const v = videoRef.current;
    if (!v || playing) return;
    const d = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 4;
    try { v.currentTime = offset % d; } catch { /* not ready */ }
  }, [offset, playing, clip?.id]);

  const toggle = () => {
    if (!clips.length) return;
    if (!playing && time >= total - 0.05) onTime(0);
    onPlayingChange(!playing);
  };
  const scale = clip ? 1 + 0.06 * Math.min(1, offset / clip.duration) : 1;

  return (
    <div className={cn('flex flex-col gap-2', className)} data-testid={testId}>
      <div className="relative w-full overflow-hidden rounded-md bg-ink" style={{ aspectRatio: `${w || 16} / ${h || 9}` }}>
        {clip ? (
          clip.video ? (
            <video key={clip.id} ref={videoRef} src={clip.video} poster={clip.poster ?? undefined} muted loop playsInline preload="auto" className="absolute inset-0 size-full object-cover" />
          ) : clip.poster ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={clip.id} src={clip.poster} alt="" className="absolute inset-0 size-full object-cover" style={{ transform: `scale(${scale})` }} />
          ) : (
            <GenArt key={clip.id} seed={clip.seed} rounded={false} className="absolute inset-0" />
          )
        ) : (
          <div className="absolute inset-0 grid place-items-center t-caption text-text-muted">{t('player.empty')}</div>
        )}
        {clip && !clip.video && (
          <span className="absolute start-2 top-2 rounded-[6px] bg-scrim px-1.5 py-0.5 text-[10px] font-semibold text-bone">{t('player.draft')}</span>
        )}
        {clip?.label && <span className="absolute end-2 top-2 max-w-[60%] truncate rounded-[6px] bg-scrim px-1.5 py-0.5 text-[10px] font-semibold text-bone">{clip.label}</span>}
        {children}
        {controls && (
          <button type="button" onClick={toggle} className="absolute inset-0 grid place-items-center opacity-0 transition-opacity hover:opacity-100 focus-visible:opacity-100" aria-label={playing ? t('player.pause') : t('player.play')}>
            <span className="grid size-14 place-items-center rounded-full bg-scrim text-bone backdrop-blur">{playing ? <Pause className="size-6" /> : <Play className="size-6 fill-current" />}</span>
          </button>
        )}
      </div>
      {controls && (
        <div className="flex items-center gap-2">
          <button type="button" onClick={toggle} className="grid size-10 shrink-0 place-items-center rounded-md bg-surface-2 text-text hover:bg-surface-3" aria-label={playing ? t('player.pause') : t('player.play')} data-testid="player-toggle">
            {playing ? <Pause className="size-4" /> : time >= total - 0.05 && total > 0 ? <RotateCcw className="size-4" /> : <Play className="size-4 fill-current" />}
          </button>
          <input type="range" min={0} max={Math.max(0.1, total)} step={0.05} value={Math.min(time, total)} onChange={(e) => { onPlayingChange(false); onTime(Number(e.target.value)); }}
            aria-label={t('player.seek')} className="h-10 min-w-0 flex-1 cursor-pointer accent-[var(--ember)]" dir="ltr" />
          <span className="shrink-0 font-mono text-[12px] text-text-muted" dir="ltr">{fmtClock(time)} / {fmtClock(total)}</span>
        </div>
      )}
    </div>
  );
}
