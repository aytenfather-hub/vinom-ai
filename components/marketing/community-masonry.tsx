import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { DemoTag } from '@/components/ui/badge';
import { Avatar } from '@/components/ui/avatar';
import { MediaTile } from '@/components/media/media-tile';
import { sampleImages, sampleVideos } from '@/lib/samples';
import { cn } from '@/lib/utils';

const AUTHORS = ['layla.creates', 'rami.frames', 'nora.studio', 'sami.makes', 'hala.ai', 'yousef.film'];

/** Deterministic mix of sample images and videos (every 3rd tile is a video). */
export function communityItems(count = 12) {
  return Array.from({ length: count }, (_, i) => {
    const isVideo = i % 3 === 1;
    const v = sampleVideos[(i * 5) % sampleVideos.length];
    const im = sampleImages[(i * 7) % sampleImages.length];
    return isVideo
      ? { id: `c${i}`, kind: 'video' as const, src: v.file, poster: v.poster, width: v.width, height: v.height, author: AUTHORS[i % AUTHORS.length] }
      : { id: `c${i}`, kind: 'image' as const, src: im.file, poster: undefined, width: im.width, height: im.height, author: AUTHORS[i % AUTHORS.length] };
  });
}

/** Signature #5 — masonry gallery; videos play on hover (desktop) / while in view (touch) via MediaTile. */
export function CommunityMasonry({ count = 16, className }: { count?: number; className?: string }) {
  const t = useTranslations('home.community');
  const tc = useTranslations('common');
  const prompts = t.raw('items') as string[];
  return (
    // packed grid (no ragged column ends): every other tile is tall; 16 tiles = 24 cells → fills 2, 3 and 4 columns evenly
    <div className={cn('grid grid-flow-dense grid-cols-2 gap-3 [grid-auto-rows:9.5rem] md:grid-cols-3 md:[grid-auto-rows:11rem] lg:grid-cols-4', className)}>
      {communityItems(count).map((it, i) => (
        <figure key={it.id} className={cn('group/fig relative overflow-hidden rounded-md', i % 2 === 0 && 'row-span-2')} data-reveal>
          <Link href="/explore" className="block size-full" aria-label={prompts[i % prompts.length]}>
            <MediaTile kind={it.kind} src={it.src} poster={it.poster} alt={prompts[i % prompts.length]} className="size-full" />
          </Link>
          <figcaption className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col gap-1.5 bg-[linear-gradient(0deg,var(--scrim),transparent)] p-3 pt-10 transition-opacity duration-200 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover/fig:opacity-100">
            <span className="line-clamp-2 t-caption text-bone">{prompts[i % prompts.length]}</span>
            <span className="flex items-center gap-1.5 t-caption text-bone/80">
              <Avatar seed={it.author} name={it.author} size={18} />
              <span className="truncate" dir="ltr">@{it.author}</span>
              <DemoTag label={tc('demo')} className="ms-auto" />
            </span>
          </figcaption>
        </figure>
      ))}
    </div>
  );
}
