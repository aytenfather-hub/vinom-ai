'use client';
import * as React from 'react';
import { GenArt } from '@/components/media/gen-art';
import { MediaTile } from '@/components/media/media-tile';
import { useCatalog } from '@/lib/api/catalog';
import { REAL_MEDIA_DEFAULT } from '@/lib/real-media';
import { heightCap, netInfo, pickSize, posterUrl, videoSources } from '@/lib/showcase';
import { toolMedia } from '@/lib/tool-media';

/** Poster width the server renders before the card is measured (a card is ~300–450 CSS px wide). */
const FIRST_POSTER_W = 960;

/**
 * Real clip of the tool (poster first; plays on hover / while in view on touch), else the procedural art. Same kill switch as real media.
 * Top-quality items (v2) pick the rendition that fits the card on this screen and network; the rest keep their v1 file.
 */
export function ToolCardMedia({ slug, seed, alt }: { slug: string; seed: string; alt: string }) {
  const catalog = useCatalog();
  const real = catalog.data ? catalog.data.flags?.['ui.real_media'] === true : REAL_MEDIA_DEFAULT;
  const m = real ? toolMedia(slug) : null;
  const ref = React.useRef<HTMLDivElement>(null);
  const [fit, setFit] = React.useState<{ h: number; w: number } | null>(null);
  const hq = m?.hq;

  React.useEffect(() => {
    if (!hq || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const cap = heightCap(netInfo());
    setFit({
      h: hq.video?.length ? pickSize(hq.video, Math.min(r.width, r.height), dpr, cap) : 0,
      w: pickSize(hq.poster, r.width, dpr, cap === Infinity ? Infinity : (cap * 16) / 9),
    });
  }, [hq]);

  if (!m) return <GenArt seed={seed} rounded={false} className="absolute inset-0 transition-transform duration-500 ease-[var(--ease-brand)] group-hover:scale-105" />;
  const cls = 'absolute inset-0 size-full transition-transform duration-500 ease-[var(--ease-brand)] group-hover:scale-105';
  if (hq) {
    const posterW = fit ? fit.w : pickSize(hq.poster, FIRST_POSTER_W);
    // until the card is measured: the smallest clip (nothing loads before the first play anyway)
    const h = fit?.h || (hq.video?.length ? pickSize(hq.video, 0) : 0);
    return (
      <div ref={ref} className="absolute inset-0">
        <MediaTile
          kind={hq.video?.length ? 'video' : 'image'}
          src={posterUrl(hq, posterW)}
          poster={hq.video?.length ? posterUrl(hq, posterW) : undefined}
          sources={h ? videoSources(hq, h) : undefined}
          alt={alt}
          rounded={false}
          className={cls}
        />
      </div>
    );
  }
  return (
    <MediaTile
      kind={m.video ? 'video' : 'image'}
      src={m.video ?? m.poster}
      poster={m.video ? m.poster : undefined}
      alt={alt}
      rounded={false}
      className={cls}
    />
  );
}
