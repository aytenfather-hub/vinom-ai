'use client';
import * as React from 'react';
import { motion } from 'motion/react';
import { useReducedMotionSafe } from '@/lib/use-reduced-motion';
import { Play, Volume2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { reveal as revealVariants } from '@/lib/motion';
import { useCatalog } from '@/lib/api/catalog';
import { REAL_MEDIA_DEFAULT, realMedia, realMediaHq } from '@/lib/real-media';
import { heightCap, netInfo, pickSize, posterOnly, posterSrcSet, posterUrl, videoSources, type ShowcaseItem } from '@/lib/showcase';

/** Phones: clips that may start by themselves in this page view (the first ones seen); others wait for a tap. */
export const TOUCH_AUTOPLAY_MAX = 3;
const touchPlayed = new WeakSet<Element>();
let touchPlayedCount = 0;
let touchPlayedPath = '';
export function touchAutoplayAllowed(el: Element | null) {
  if (!el) return false;
  if (typeof location !== 'undefined' && location.pathname !== touchPlayedPath) { touchPlayedPath = location.pathname; touchPlayedCount = 0; }
  if (touchPlayed.has(el)) return true;
  if (touchPlayedCount >= TOUCH_AUTOPLAY_MAX) return false;
  touchPlayed.add(el);
  touchPlayedCount += 1;
  return true;
}

/**
 * Media tile for results & galleries.
 * - Video: plays on hover (desktop) and while in view on touch devices (signature #5). Muted, looped, inline.
 * - reveal: blur → sharp with an ember scan line (signature #4) — use once when a result first appears.
 */
export const MediaTile = React.memo(function MediaTile({
  kind, src: srcIn, poster: posterIn, width, height, alt = '', className, mediaClassName, reveal = false, fit = 'cover', controls = false, hasAudio, rounded = true, priority = false, sources: sourcesIn, sizes = '(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw', item,
}: {
  kind: 'image' | 'video' | 'audio'; src: string; poster?: string; width?: number; height?: number; alt?: string; className?: string; mediaClassName?: string;
  reveal?: boolean; fit?: 'cover' | 'contain'; controls?: boolean; hasAudio?: boolean; rounded?: boolean; priority?: boolean;
  /** video only: renditions in order of preference (the browser plays the first it supports); replaces `src` */
  sources?: { src: string; type: string }[];
  /** images with top-quality renditions: the layout width hint for srcset (default: a gallery column) */
  sizes?: string;
  /** a top-quality (v2) item given directly (its poster and renditions), when `src` is not a sample path */
  item?: ShowcaseItem;
}) {
  const reduce = useReducedMotionSafe();
  // placeholder samples → real results of our models (flag ui.real_media, a kill switch); anything else is shown as given.
  // While the catalog loads (and on the server) the code default applies, so the page never fetches both sets.
  const catalog = useCatalog();
  const real = catalog.data ? catalog.data.flags?.['ui.real_media'] === true : REAL_MEDIA_DEFAULT;
  const src = (real && realMedia(srcIn)) || srcIn;
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const wrapRef = React.useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = React.useState(false);
  // top-quality renditions of the same sample (v2): sized to this tile on this screen and network once measured
  const hq = item ?? (real ? realMediaHq(srcIn) : null);
  const hqPoster = (real ? realMediaHq(posterIn) : null) ?? (kind === 'video' ? item ?? null : null);
  const [box, setBox] = React.useState<{ w: number; h: number; dpr: number; cap: number; still: boolean } | null>(null);
  React.useEffect(() => {
    if (!(hq || hqPoster) || !wrapRef.current) return;
    const r = wrapRef.current.getBoundingClientRect();
    const net = netInfo();
    setBox({ w: r.width, h: r.height, dpr: window.devicePixelRatio || 1, cap: heightCap(net), still: posterOnly(net) });
  }, [hq, hqPoster]);
  // a v2 poster is a lazy <picture> under the video (AVIF/WebP, sized by srcset): a <video poster> would download at
  // once, off-screen too, and again when the measured size changes it. Other posters stay on the element.
  const posterPicture = kind === 'video' && !controls && hqPoster ? hqPoster : null;
  const poster = posterPicture
    ? undefined
    : hqPoster
      ? posterUrl(hqPoster, box ? pickSize(hqPoster.poster, box.w, box.dpr) : pickSize(hqPoster.poster, 960))
      : (real && realMedia(posterIn)) || posterIn;
  const sources = sourcesIn ?? (kind === 'video' && hq?.video?.length ? videoSources(hq, box ? pickSize(hq.video, Math.min(box.w, box.h), box.dpr, box.cap) : pickSize(hq.video, 0)) : undefined);

  // Below-the-fold tiles mount their media only when they come within ~1.5 screens: the page HTML stays small (no
  // srcset lists for tiles nobody has reached) and nothing is fetched early. Priority, player and reveal tiles mount at once.
  const deferMount = !priority && !controls && !reveal;
  const [near, setNear] = React.useState(!deferMount);
  React.useEffect(() => {
    if (near || !wrapRef.current) return;
    if (typeof IntersectionObserver === 'undefined') { setNear(true); return; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setNear(true); io.disconnect(); } }, { rootMargin: '1200px 0px' });
    io.observe(wrapRef.current);
    return () => io.disconnect();
  }, [near]);

  React.useEffect(() => {
    if (kind !== 'video' || controls) return;
    const touch = window.matchMedia('(hover: none)').matches;
    if (!touch || !wrapRef.current || !near) return;
    const io = new IntersectionObserver(([e]) => {
      const v = videoRef.current;
      if (!v) return;
      // phones: only the first few clips of a visit play by themselves (data); the rest play on hover/tap
      if (e.isIntersecting && e.intersectionRatio > 0.6 && touchAutoplayAllowed(wrapRef.current)) v.play().then(() => setPlaying(true)).catch(() => {});
      else { v.pause(); setPlaying(false); }
    }, { threshold: [0, 0.6, 1] });
    io.observe(wrapRef.current);
    return () => io.disconnect();
  }, [kind, controls, near]);

  const onEnter = () => { if (kind === 'video' && !controls) videoRef.current?.play().then(() => setPlaying(true)).catch(() => {}); };
  const onLeave = () => { if (kind === 'video' && !controls) { videoRef.current?.pause(); setPlaying(false); } };
  const ratio = width && height ? `${width} / ${height}` : undefined;

  const fitCls = fit === 'cover' ? 'object-cover' : 'object-contain';
  const picture = (it: ShowcaseItem, cls: string) => (
    <picture className={cls}>
      <source type="image/avif" srcSet={posterSrcSet(it, 'avif')} sizes={sizes} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={posterUrl(it, pickSize(it.poster, 960))} srcSet={posterSrcSet(it, 'webp')} sizes={sizes} alt={kind === 'video' ? '' : alt} width={width} height={height} loading={priority ? 'eager' : 'lazy'} fetchPriority={priority ? 'high' : undefined} decoding="async" className={cn('size-full', fitCls, mediaClassName)} />
    </picture>
  );

  // data saver / slow network: a showcase clip stays its poster (nothing to play, nothing fetched)
  const still = !!(posterPicture && box?.still);

  const media =
    still && posterPicture ? (
      picture(posterPicture, 'block size-full')
    ) : kind === 'video' ? (
      <>
      {posterPicture ? picture(posterPicture, 'absolute inset-0 block size-full') : null}
      <video
        ref={videoRef}
        // a new rendition list = a new element, so the browser picks again (nothing has loaded before the first play)
        key={sources?.[0]?.src}
        src={sources?.length ? undefined : src}
        poster={poster}
        muted={!controls}
        loop
        playsInline
        controls={controls}
        // hover/scroll tiles with a poster fetch nothing until they play (real clips are remote: ~300 KB each)
        preload={priority ? 'auto' : (poster || posterPicture) && !controls ? 'none' : 'metadata'}
        className={cn('size-full', posterPicture && 'relative', fitCls, mediaClassName)}
        aria-label={alt}
      >
        {sources?.map((s) => <source key={s.src} src={s.src} type={s.type} />)}
      </video>
      </>
    ) : kind === 'audio' ? (
      <div className="flex size-full flex-col items-center justify-center gap-3 bg-surface-2 p-4">
        <Volume2 className="size-8 text-text-muted" />
        <audio src={src} controls className="w-full max-w-xs" preload="none" />
      </div>
    ) : hq ? (
      picture(hq, 'block size-full')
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
      <motion.div className="relative size-full" variants={revealVariants} initial={reveal && !reduce ? 'hidden' : false} animate="show">
        {near ? media : null}
      </motion.div>
      {reveal && !reduce && (
        <motion.div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-1/3 bg-[linear-gradient(180deg,transparent,rgba(255,74,28,.28),transparent)]" initial={{ y: '-100%', opacity: 1 }} animate={{ y: '300%', opacity: 0 }} transition={{ duration: 1.1, ease: [0.2, 0.8, 0.2, 1] }} />
      )}
      {kind === 'video' && !controls && !playing && !still && near && (
        <span className="pointer-events-none absolute bottom-2 start-2 inline-flex items-center gap-1 rounded-sm bg-scrim px-1.5 py-1 text-[11px] text-bone backdrop-blur-sm">
          <Play className="size-3 fill-current" />
          {hasAudio ? <Volume2 className="size-3" /> : null}
        </span>
      )}
    </div>
  );
});
