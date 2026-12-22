'use client';
import * as React from 'react';
import { ViewTransition } from 'react';
import { useTranslations } from 'next-intl';
import { AudioLines } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { MediaTile } from '@/components/media/media-tile';
import { GenArt } from '@/components/media/gen-art';
import { AiBadge } from '@/components/media/ai-badge';
import { Avatar } from '@/components/ui/avatar';
import { DemoTag } from '@/components/ui/badge';
import { getModel } from '@/lib/catalog/models';
import { cn, fmtDuration } from '@/lib/utils';
import type { ExploreItem } from '@/lib/types';
import { LikeButton } from './like-button';
import { ReportButton } from './report-button';

/** Shared view-transition name: the card media morphs into the detail hero. */
export const exploreVtName = (id: string) => `xp-${id.replace(/[^a-zA-Z0-9_-]/g, '')}`;

/** Media for an explore item; audio gets generated cover art (no player inside links). */
export function ExploreMedia({ item, className, priority }: { item: ExploreItem; className?: string; priority?: boolean }) {
  if (item.kind === 'audio') {
    return (
      <GenArt seed={item.id} className={cn('aspect-square w-full', className)}>
        <div className="grid aspect-square place-items-center">
          <span className="grid size-14 place-items-center rounded-full bg-scrim text-bone backdrop-blur-sm"><AudioLines className="size-6" /></span>
        </div>
      </GenArt>
    );
  }
  return (
    <MediaTile
      kind={item.kind}
      src={item.url}
      poster={item.thumbUrl}
      width={item.width}
      height={item.height}
      alt={item.title}
      className={cn('w-full', className)}
      priority={priority}
    />
  );
}

export function ExploreCard({ item, priority }: { item: ExploreItem; priority?: boolean }) {
  const t = useTranslations('explore');
  const tc = useTranslations('common');
  const model = getModel(item.model);
  return (
    <article className="group/card relative" data-testid="explore-card">
      <div className="relative overflow-hidden rounded-md">
        <Link href={`/explore/${item.id}`} className="block rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ultra" aria-label={t('openItem', { title: item.title })}>
          <ViewTransition name={exploreVtName(item.id)} share="auto" default="none">
            <div className="transition-transform duration-[400ms] ease-[var(--ease-brand)] group-hover/card:scale-[1.015] motion-reduce:transform-none">
              <ExploreMedia item={item} priority={priority} />
            </div>
          </ViewTransition>
          <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-[linear-gradient(to_top,var(--scrim),transparent)] opacity-0 transition-opacity duration-200 group-hover/card:opacity-100 max-md:hidden" />
          <p className="pointer-events-none absolute inset-x-3 bottom-3 line-clamp-2 t-caption text-bone opacity-0 transition-opacity duration-200 group-hover/card:opacity-100 max-md:hidden">{item.prompt}</p>
        </Link>
        <div className="pointer-events-none absolute inset-x-2 top-2 flex items-start justify-between gap-2">
          <div className="flex items-center gap-1.5"><AiBadge /><DemoTag label={tc('demo')} className="pointer-events-auto" /></div>
          <div className="pointer-events-auto flex items-center gap-1.5">
            {item.durationSec ? <span className="inline-flex h-8 items-center rounded-sm bg-scrim px-2 font-mono text-[11px] text-bone backdrop-blur-sm" dir="ltr">{fmtDuration(item.durationSec)}</span> : null}
            <ReportButton target={{ generationId: item.id }} ownerUsername={item.author.username} variant="overlay" className="opacity-0 transition-opacity focus-visible:opacity-100 group-hover/card:opacity-100 max-md:opacity-100" />
            <LikeButton id={item.id} liked={item.liked} likes={item.likes} />
          </div>
        </div>
      </div>
      <div className="mt-2 flex min-w-0 items-center justify-between gap-2 px-0.5">
        <Link href={`/u/${item.author.username}`} className="flex min-h-10 min-w-0 items-center gap-2 rounded-sm text-text-muted hover:text-text">
          <Avatar seed={item.author.avatarSeed} name={item.author.displayName} size={24} />
          <span className="truncate t-caption">{item.author.displayName}</span>
        </Link>
        {model ? <span className="shrink-0 truncate t-caption text-text-muted" dir="ltr">{model.name}</span> : null}
      </div>
    </article>
  );
}
