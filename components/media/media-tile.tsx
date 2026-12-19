'use client';
import * as React from 'react';
import { motion } from 'motion/react';
import { useReducedMotionSafe } from '@/lib/use-reduced-motion';
import { Play, Volume2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { reveal as revealVariants } from '@/lib/motion';
import { useCatalog } from '@/lib/api/catalog';
import { REAL_MEDIA_DEFAULT, realMedia } from '@/lib/real-media';

/**
 * Media tile for results & galleries.
 * - Video: plays on hover (desktop) and while in view on touch devices (signature #5). Muted, looped, inline.
 * - reveal: blur → sharp with an ember scan line (signature #4) — use once when a result first appears.
 */
export const MediaTile = React.memo(function MediaTile({
  kind, src: srcIn, poster: posterIn, width, height, alt = '', className, mediaClassName, reveal = false, fit = 'cover', controls = false, hasAudio, rounded = true, priority = false,
}: {
  kind: 'image' | 'video' | 'audio'; src: string; poster?: string; width?: number; height?: number; alt?: string; className?: string; mediaClassName?: string;
  reveal?: boolean; fit?: 'cover' | 'contain'; controls?: boolean; hasAudio?: boolean; rounded?: boolean; priority?: boolean;
}) {
  const reduce = useReducedMotionSafe();
  // placeholder samples → real results of our models (flag ui.real_media, a kill switch); anything else is shown as given.
  // While the catalog loads (and on the server) the code default applies, so the page never fetches both sets.
  const catalog = useCatalog();
  const real = catalog.data ? catalog.data.flags?.['ui.real_media'] === true : REAL_MEDIA_DEFAULT;
  const src = (real && realMedia(srcIn)) || srcIn;
  const poster = (real && realMedia(posterIn)) || posterIn;
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const wrapRef = React.useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = React.useState(false);

  React.useEffect(() => {
    if (kind !== 'video' || controls) return;
    const touch = window.matchMedia('(hover: none)').matches;
    if (!touch || !wrapRef.current) return;
    const io = new IntersectionObserver(([e]) => {
      const v = videoRef.current;
      if (!v) return;
      if (e.isIntersecting && e.intersectionRatio > 0.6) v.play().then(() => setPlaying(true)).catch(() => {});
      else { v.pause(); setPlaying(false); }
    }, { threshold: [0, 0.6, 1] });
    io.observe(wrapRef.current);
    return () => io.disconnect();
  }, [kind, controls]);

  const onEnter = () => { if (kind === 'video' && !controls) videoRef.current?.play().then(() => setPlaying(true)).catch(() => {}); };
  const onLeave = () => { if (kind === 'video' && !controls) { videoRef.current?.pause(); setPlaying(false); } };
  const ratio = width && height ? `${width} / ${height}` : undefined;

  const media =
    kind === 'video' ? (
      <video
        ref={videoRef}
        src={src}
        poster={poster}
        muted={!controls}
        loop
        playsInline
        controls={controls}
        // hover/scroll tiles with a poster fetch nothing until they play (real clips are remote: ~300 KB each)
        preload={priority ? 'auto' : poster && !controls ? 'none' : 'metadata'}
        className={cn('size-full', fit === 'cover' ? 'object-cover' : 'object-contain', mediaClassName)}
        aria-label={alt}
      />
    ) : kind === 'audio' ? (
      <div className="flex size-full flex-col items-center justify-center gap-3 bg-surface-2 p-4">
        <Volume2 className="size-8 text-text-muted" />
        <audio src={src} controls className="w-full max-w-xs" preload="none" />
      </div>
    ) : (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={src} alt={alt} width={width} height={height} loading={priority ? 'eager' : 'lazy'} decoding="async" className={cn('size-full', fit === 'cover' ? 'object-cover' : 'object-contain', mediaClassName)} />
    );

  return (
    <div
      ref={wrapRef}
      onMouseEnter={onEnter}
      onMouseLeave={onLeave}
      className={cn('group/media relative overflow-hidden bg-surface-2', rounded && 'rounded-md', className)}
      style={{ aspectRatio: ratio }}
    >
      {/* always the same wrapper: when "reveal" ends the media element is not moved, so it never reloads */}
      <motion.div className="size-full" variants={revealVariants} initial={reveal && !reduce ? 'hidden' : false} animate="show">
        {media}
      </motion.div>
      {reveal && !reduce && (
        <motion.div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-1/3 bg-[linear-gradient(180deg,transparent,rgba(255,74,28,.28),transparent)]" initial={{ y: '-100%', opacity: 1 }} animate={{ y: '300%', opacity: 0 }} transition={{ duration: 1.1, ease: [0.2, 0.8, 0.2, 1] }} />
      )}
      {kind === 'video' && !controls && !playing && (
        <span className="pointer-events-none absolute bottom-2 start-2 inline-flex items-center gap-1 rounded-sm bg-scrim px-1.5 py-1 text-[11px] text-bone backdrop-blur-sm">
          <Play className="size-3 fill-current" />
          {hasAudio ? <Volume2 className="size-3" /> : null}
        </span>
      )}
    </div>
  );
});
