'use client';
import { GenArt } from '@/components/media/gen-art';
import { MediaTile } from '@/components/media/media-tile';
import { useCatalog } from '@/lib/api/catalog';
import { REAL_MEDIA_DEFAULT } from '@/lib/real-media';
import { toolMedia } from '@/lib/tool-media';

/** Real clip of the tool (poster first; plays on hover / while in view on touch), else the procedural art. Same kill switch as real media. */
export function ToolCardMedia({ slug, seed, alt }: { slug: string; seed: string; alt: string }) {
  const catalog = useCatalog();
  const real = catalog.data ? catalog.data.flags?.['ui.real_media'] === true : REAL_MEDIA_DEFAULT;
  const m = real ? toolMedia(slug) : null;
  if (!m) return <GenArt seed={seed} rounded={false} className="absolute inset-0 transition-transform duration-500 ease-[var(--ease-brand)] group-hover:scale-105" />;
  return (
    <MediaTile
      kind={m.video ? 'video' : 'image'}
      src={m.video ?? m.poster}
      poster={m.video ? m.poster : undefined}
      alt={alt}
      rounded={false}
      className="absolute inset-0 size-full transition-transform duration-500 ease-[var(--ease-brand)] group-hover:scale-105"
    />
  );
}
