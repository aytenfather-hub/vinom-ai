'use client';
import * as React from 'react';
import { cn } from '@/lib/utils';
import { REAL_MEDIA_DEFAULT, realMedia, realMediaHq } from '@/lib/real-media';
import { heightCap, netInfo, pickSize, posterSrcSet, posterUrl, videoSources, type ShowcaseItem } from '@/lib/showcase';

/**
 * Decorative showcase media for a sample path (`/samples/...`): the same picture at top quality (v2 renditions)
 * when it has them, else its real v1 file, else the path as given. Display only — nothing here changes behaviour.
 *
 * Images: AVIF then WebP, every width in srcset + sizes, lazy unless `priority` (then fetchpriority=high).
 * Video: the poster shows at once; the clip is attached only when the tile is on screen, at the rendition that fits
 * the tile (CSS px × DPR) within the network cap, plays while visible and pauses when it leaves the screen or the tab
 * is hidden. Reduced motion, data saver or a slow network → the poster only.
 */

const hqFor = (src: string | undefined): ShowcaseItem | null => (REAL_MEDIA_DEFAULT ? realMediaHq(src) : null);
const plain = (src: string) => (REAL_MEDIA_DEFAULT && realMedia(src)) || src;

export function SampleImage({ src, alt = '', sizes = '50vw', priority = false, width, height, className, style }: {
  src: string; alt?: string; sizes?: string; priority?: boolean; width?: number; height?: number; className?: string; style?: React.CSSProperties;
}) {
  return <ShowcasePicture item={hqFor(src)} fallback={plain(src)} alt={alt} sizes={sizes} priority={priority} width={width} height={height} className={className} style={style} />;
}

/** The best URL for a sample still at about `w` px wide (for places that need one URL, e.g. a CSS background). */
export function sampleStillUrl(src: string, w = 960): string {
  const it = hqFor(src);
  return it ? posterUrl(it, pickSize(it.poster, w)) : plain(src);
}

function ShowcasePicture({ item, fallback, alt, sizes, priority, width, height, className, style }: {
  item: ShowcaseItem | null; fallback: string; alt: string; sizes: string; priority: boolean; width?: number; height?: number; className?: string; style?: React.CSSProperties;
}) {
  const common = { alt, width, height, style, decoding: 'async' as const, loading: priority ? ('eager' as const) : ('lazy' as const), fetchPriority: priority ? ('high' as const) : undefined, className: cn('size-full object-cover', className) };
  // eslint-disable-next-line @next/next/no-img-element
  if (!item) return <img src={fallback} {...common} />;
  return (
    <picture className="contents">
      <source type="image/avif" srcSet={posterSrcSet(item, 'avif')} sizes={sizes} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={posterUrl(item, pickSize(item.poster, 960))} srcSet={posterSrcSet(item, 'webp')} sizes={sizes} {...common} />
    </picture>
  );
}

/** Clip for a sample video path; `poster` is the sample's poster path. Fills its parent (position it yourself). */
export function SampleVideo({ src, poster, item, alt = '', sizes = '50vw', priority = false, className, testId }: {
  src: string; poster: string; alt?: string; sizes?: string; priority?: boolean; className?: string; testId?: string;
  /** renditions of this clip when they are not keyed by its sample path */
  item?: ShowcaseItem;
}) {
  const hq = (REAL_MEDIA_DEFAULT && item) || hqFor(src);
  const hqPoster = (REAL_MEDIA_DEFAULT && item) || hqFor(poster) || hq;
  const wrap = React.useRef<HTMLDivElement>(null);
  const video = React.useRef<HTMLVideoElement>(null);
  const [h, setH] = React.useState(0); // chosen rendition (0 = poster only)
  const [visible, setVisible] = React.useState(false);

  React.useEffect(() => {
    const el = wrap.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const net = netInfo();
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.reduceMotion === 'true'
      || net.saveData || /(^|-)2g|3g/.test(net.effectiveType ?? '');
    if (still) return;
    const io = new IntersectionObserver(([e]) => {
      setVisible(e.isIntersecting);
      if (e.isIntersecting && hq?.video?.length) {
        const r = el.getBoundingClientRect();
        setH((cur) => cur || pickSize(hq.video!, Math.min(r.width, r.height), window.devicePixelRatio || 1, heightCap(net)));
      } else if (e.isIntersecting && !hq) setH(-1); // no renditions: the plain file
    }, { rootMargin: '150px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [hq]);

  // play only while on screen and the tab is shown
  React.useEffect(() => {
    const v = video.current;
    if (!v) return;
    const sync = () => { if (visible && !document.hidden) v.play().catch(() => {}); else v.pause(); };
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, [visible, h]);

  const posterSrc = hqPoster ? posterUrl(hqPoster, pickSize(hqPoster.poster, 960)) : plain(poster);
  return (
    <div ref={wrap} className={cn('relative size-full', className)} data-testid={testId}>
      <ShowcasePicture item={hqPoster} fallback={plain(poster)} alt={alt} sizes={sizes} priority={priority} />
      {h !== 0 ? (
        <video
          ref={video}
          key={h}
          src={h < 0 ? plain(src) : undefined}
          poster={posterSrc}
          muted
          loop
          playsInline
          preload="auto"
          aria-label={alt || undefined}
          aria-hidden={alt ? undefined : true}
          className="absolute inset-0 size-full object-cover"
        >
          {h > 0 && hq ? videoSources(hq, h).map((s) => <source key={s.src} src={s.src} type={s.type} />) : null}
        </video>
      ) : null}
    </div>
  );
}
