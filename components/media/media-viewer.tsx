'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { Maximize, Minimize, Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { cn } from '@/lib/utils';
import { AiBadge } from './ai-badge';

/**
 * Full-size viewer for one result (lightbox). The media keeps its own shape (9:16, 1:1, 16:9 …) and is
 * fitted inside the available space without cropping (contain). The size comes from the file itself
 * (naturalWidth / videoWidth) — the stored width/height are only a first guess — so old results without
 * stored sizes are shown correctly too. Videos get a real player: play / pause, sound, time bar,
 * full screen, and they loop.
 */
export function MediaViewer({ kind, src, poster, width, height, alt = '', className }: {
  kind: 'image' | 'video'; src: string; poster?: string; width?: number; height?: number; alt?: string; className?: string;
}) {
  const boxRef = React.useRef<HTMLDivElement>(null);
  const [natural, setNatural] = React.useState<{ w: number; h: number } | null>(width && height ? { w: width, h: height } : null);
  const [avail, setAvail] = React.useState<{ w: number; h: number } | null>(null);

  React.useEffect(() => setNatural(width && height ? { w: width, h: height } : null), [src, width, height]);
  React.useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setAvail({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // fit (contain) the media's own ratio into the space we have
  let size: { width: number; height: number } | undefined;
  if (natural && avail && avail.w > 0 && avail.h > 0) {
    const r = natural.w / natural.h;
    const w = Math.min(avail.w, avail.h * r);
    size = { width: Math.floor(w), height: Math.floor(w / r) };
  }

  return (
    <div ref={boxRef} className={cn('relative flex size-full min-h-0 min-w-0 items-center justify-center', className)} data-testid="media-viewer">
      <div className="relative overflow-hidden rounded-md" style={size ?? { width: '100%', height: '100%' }} data-ratio={natural ? (natural.w / natural.h).toFixed(3) : undefined}>
        {kind === 'video' ? (
          <VideoPlayer src={src} poster={poster} alt={alt} onSize={(w, h) => setNatural((n) => (n && n.w === w && n.h === h ? n : { w, h }))} />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={src}
            alt={alt}
            decoding="async"
            className="size-full object-contain"
            onLoad={(e) => {
              const i = e.currentTarget;
              if (i.naturalWidth && i.naturalHeight) setNatural({ w: i.naturalWidth, h: i.naturalHeight });
            }}
            data-testid="media-viewer-image"
          />
        )}
        <AiBadge className="absolute start-2 top-2 z-10" />
      </div>
    </div>
  );
}

const fmt = (s: number) => {
  if (!Number.isFinite(s) || s < 0) s = 0;
  const m = Math.floor(s / 60);
  return `${m}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
};

function VideoPlayer({ src, poster, alt, onSize }: { src: string; poster?: string; alt: string; onSize: (w: number, h: number) => void }) {
  const t = useTranslations('studio.player');
  const wrap = React.useRef<HTMLDivElement>(null);
  const v = React.useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = React.useState(false);
  const [muted, setMuted] = React.useState(false);
  const [volume, setVolume] = React.useState(1);
  const [time, setTime] = React.useState(0);
  const [dur, setDur] = React.useState(0);
  const [full, setFull] = React.useState(false);
  const [idle, setIdle] = React.useState(false);
  const idleTimer = React.useRef<number | undefined>(undefined);

  const poke = React.useCallback(() => {
    setIdle(false);
    window.clearTimeout(idleTimer.current);
    idleTimer.current = window.setTimeout(() => setIdle(true), 2200);
  }, []);

  const toggle = React.useCallback(() => {
    const el = v.current;
    if (!el) return;
    if (el.paused) el.play().catch(() => {});
    else el.pause();
    poke();
  }, [poke]);

  const toggleFull = React.useCallback(() => {
    const el = v.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else if (wrap.current?.requestFullscreen) wrap.current.requestFullscreen().catch(() => el?.webkitEnterFullscreen?.());
    else el?.webkitEnterFullscreen?.(); // iPhone
  }, []);

  React.useEffect(() => {
    const onFs = () => setFull(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  // autoplay with sound when the browser allows it, otherwise muted
  React.useEffect(() => {
    const el = v.current;
    if (!el) return;
    el.play().catch(() => {
      el.muted = true;
      setMuted(true);
      el.play().catch(() => {});
    });
    poke();
    return () => window.clearTimeout(idleTimer.current);
  }, [src, poke]);

  const onKey = (e: React.KeyboardEvent) => {
    const el = v.current;
    if (!el) return;
    if (e.key === ' ' || e.key === 'k') { e.preventDefault(); toggle(); }
    else if (e.key === 'm') { el.muted = !el.muted; setMuted(el.muted); }
    else if (e.key === 'f') toggleFull();
    else if (e.key === 'ArrowUp') { e.preventDefault(); el.currentTime = Math.min(el.duration || 0, el.currentTime + 5); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); el.currentTime = Math.max(0, el.currentTime - 5); }
  };

  const pct = dur > 0 ? (time / dur) * 100 : 0;
  return (
    <div
      ref={wrap}
      className={cn('group/player relative size-full bg-black', idle && playing && 'cursor-none')}
      onMouseMove={poke}
      onTouchStart={poke}
      onKeyDown={onKey}
      tabIndex={0}
      role="group"
      aria-label={alt || t('video')}
      data-testid="video-player"
    >
      <video
        ref={v}
        src={src}
        poster={poster}
        loop
        playsInline
        preload="auto"
        className="size-full object-contain"
        onClick={toggle}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => {
          const el = e.currentTarget;
          setDur(el.duration);
          if (el.videoWidth && el.videoHeight) onSize(el.videoWidth, el.videoHeight);
        }}
        onDurationChange={(e) => setDur(e.currentTarget.duration)}
        onVolumeChange={(e) => { setMuted(e.currentTarget.muted); setVolume(e.currentTarget.volume); }}
        data-testid="video-player-media"
      />
      {!playing ? (
        <button type="button" onClick={toggle} aria-label={t('play')} className="absolute inset-0 m-auto grid size-16 place-items-center rounded-full bg-black/55 text-white backdrop-blur transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-white">
          <Play className="ml-1 size-7 fill-current" />
        </button>
      ) : null}
      <div
        dir="ltr"
        className={cn(
          'absolute inset-x-0 bottom-0 flex items-center gap-2 bg-gradient-to-t from-black/75 to-transparent px-3 pb-2 pt-8 text-white transition-opacity duration-200',
          idle && playing ? 'opacity-0 group-focus-within/player:opacity-100' : 'opacity-100',
        )}
      >
        <button type="button" onClick={toggle} aria-label={playing ? t('pause') : t('play')} className="grid size-8 shrink-0 place-items-center rounded-sm hover:bg-white/15" data-testid="video-player-toggle">
          {playing ? <Pause className="size-4 fill-current" /> : <Play className="size-4 fill-current" />}
        </button>
        <span className="shrink-0 font-mono text-[12px] tabular-nums">{fmt(time)}</span>
        <input
          type="range"
          min={0}
          max={dur || 0}
          step={0.01}
          value={Math.min(time, dur || 0)}
          onChange={(e) => { const el = v.current; if (el) el.currentTime = Number(e.target.value); poke(); }}
          aria-label={t('seek')}
          aria-valuetext={`${fmt(time)} / ${fmt(dur)}`}
          className="h-1 min-w-0 flex-1 cursor-pointer accent-white"
          style={{ background: `linear-gradient(to right, #fff ${pct}%, rgba(255,255,255,.3) ${pct}%)` }}
          data-testid="video-player-seek"
        />
        <span className="shrink-0 font-mono text-[12px] tabular-nums text-white/75">{fmt(dur)}</span>
        <button
          type="button"
          onClick={() => { const el = v.current; if (el) { el.muted = !el.muted; if (!el.muted && el.volume === 0) el.volume = 1; } }}
          aria-label={muted || volume === 0 ? t('unmute') : t('mute')}
          className="grid size-8 shrink-0 place-items-center rounded-sm hover:bg-white/15"
          data-testid="video-player-mute"
        >
          {muted || volume === 0 ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
        </button>
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={muted ? 0 : volume}
          onChange={(e) => { const el = v.current; if (el) { el.volume = Number(e.target.value); el.muted = el.volume === 0; } }}
          aria-label={t('volume')}
          className="hidden h-1 w-20 shrink-0 cursor-pointer accent-white sm:block"
        />
        <button type="button" onClick={toggleFull} aria-label={full ? t('exitFullscreen') : t('fullscreen')} className="grid size-8 shrink-0 place-items-center rounded-sm hover:bg-white/15" data-testid="video-player-fullscreen">
          {full ? <Minimize className="size-4" /> : <Maximize className="size-4" />}
        </button>
      </div>
    </div>
  );
}
