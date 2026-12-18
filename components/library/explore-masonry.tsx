'use client';
import { useTranslations } from 'next-intl';
import { Heart } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { MediaTile } from '@/components/media/media-tile';
import { Avatar } from '@/components/ui/avatar';
import { DemoTag } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import type { ExploreItem } from '@/lib/types';

/** Masonry of published community items (CSS columns). Each tile links to /explore/[id]. */
export function ExploreMasonry({ items, className, showAuthor = true, testId }: { items: ExploreItem[]; className?: string; showAuthor?: boolean; testId?: string }) {
  const tc = useTranslations('common');
  return (
    <div className={cn('columns-2 gap-3 md:columns-3 xl:columns-4', className)} data-testid={testId}>
      {items.map((it) => (
        <Link key={it.id} href={`/explore/${it.id}`} className="group mb-3 block break-inside-avoid focus-visible:outline-none" data-testid="masonry-item">
          <div className="relative overflow-hidden rounded-md ring-ultra transition-shadow group-focus-visible:ring-2">
            <MediaTile kind={it.kind} src={it.url} poster={it.thumbUrl} width={it.width} height={it.height} alt={it.title} />
            {it.demo ? <DemoTag className="absolute end-2 top-2" label={tc('demo')} /> : null}
          </div>
          <div className="mt-1.5 flex items-center justify-between gap-2 t-caption text-text-muted">
            {showAuthor ? (
              <span className="flex min-w-0 items-center gap-1.5">
                <Avatar seed={it.author.avatarSeed} name={it.author.displayName} size={18} />
                <span className="truncate" dir="ltr">@{it.author.username}</span>
              </span>
            ) : <span className="truncate">{it.title}</span>}
            <span className="inline-flex shrink-0 items-center gap-1 font-mono tabular-nums" dir="ltr">
              <Heart className={cn('size-3', it.liked && 'fill-current text-ember-ink')} aria-hidden />{it.likes}
            </span>
          </div>
        </Link>
      ))}
    </div>
  );
}

export function MasonrySkeleton({ n = 8 }: { n?: number }) {
  const hs = ['aspect-[4/5]', 'aspect-square', 'aspect-[3/4]', 'aspect-video', 'aspect-[9/16]'];
  return (
    <div className="columns-2 gap-3 md:columns-3 xl:columns-4" aria-hidden>
      {Array.from({ length: n }).map((_, i) => <Skeleton key={i} className={cn('mb-3 w-full break-inside-avoid', hs[i % hs.length])} />)}
    </div>
  );
}
