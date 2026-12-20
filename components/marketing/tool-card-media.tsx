'use client';
import * as React from 'react';
import { GenArt } from '@/components/media/gen-art';
import { MediaTile } from '@/components/media/media-tile';
import { useCatalog } from '@/lib/api/catalog';
import { REAL_MEDIA_DEFAULT } from '@/lib/real-media';
import { heightCap, netInfo, pickSize, posterUrl, videoSources } from '@/lib/showcase';
import { toolMedia } from '@/lib/tool-media';

/** A tool card's width: 1 column on small phones, 2 from 390px, 4 from 1024px (the home grid; the tools page is close) */
const CARD_SIZES = '(min-width: 1024px) 25vw, (min-width: 390px) 50vw, 100vw';

/**
 * Real clip of the tool (poster first; plays on hover / while in view on touch), else the procedural art. Same kill switch as real media.
 * Top-quality items (v2) pick the rendition that fits the card on this screen and network; the rest keep their v1 file.
 */
export function ToolCardMedia({ slug, seed, alt }: { slug: string; seed: string; alt: string }) {
  const catalog = useCatalog();
  const real = catalog.data ? catalog.data.flags?.['ui.real_media'] === true : REAL_MEDIA_DEFAULT;
  const m = real ? toolMedia(slug) : null;
  const ref = React.useRef<HTMLDivElement>(null);
  const [clipH, setClipH] = React.useState(0);
  const hq = m?.hq;

  React.useEffect(() => {
    if (!hq || !ref.current) return;
    // the clip rendition for this card on this screen and network (the poster is picked by srcset/sizes)
    const r = ref.current.getBoundingClientRect();
    if (hq.video?.length) setClipH(pickSize(hq.video, Math.min(r.width, r.height), window.devicePixelRatio || 1, heightCap(netInfo())));
  }, [hq]);

  if (!m) return <GenArt seed={seed} rounded={false} className="absolute inset-0 transition-transform duration-500 ease-[var(--ease-brand)] group-hover:scale-105" />;
  const cls = 'absolute inset-0 size-full transition-transform duration-500 ease-[var(--ease-brand)] group-hover:scale-105';
  if (hq) {
    // until the card is measured: the smallest clip (nothing loads before the first play anyway)
    const h = clipH || (hq.video?.length ? pickSize(hq.video, 0) : 0);
    return (
      <div ref={ref} className="absolute inset-0">
        <MediaTile
          kind={hq.video?.length ? 'video' : 'image'}
          src={posterUrl(hq, pickSize(hq.poster, 960))}
          item={hq}
          sizes={CARD_SIZES}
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
