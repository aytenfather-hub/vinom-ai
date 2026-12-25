'use client';
import { Play } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * A still picture for a small tile: the image itself, or for a video its poster, else its first frame
 * (a muted <video preload="metadata"> paused at 0.1 s). Never an <img> pointing at a video file, which shows
 * as a broken or black box. Videos get a small play mark so they read as videos.
 */
export function StillThumb({ kind, url, thumbUrl, className }: { kind: 'image' | 'video'; url: string; thumbUrl?: string; className?: string }) {
  if (kind === 'video') {
    return (
      <span className={cn('relative block bg-surface-2', className)}>
        {thumbUrl
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={thumbUrl} alt="" className="size-full object-cover" loading="lazy" />
          : <video src={`${url}#t=0.1`} muted playsInline preload="metadata" aria-hidden className="size-full object-cover" />}
        <span aria-hidden className="absolute bottom-1 start-1 grid size-5 place-items-center rounded-full bg-scrim text-bone"><Play className="size-2.5 fill-current" /></span>
      </span>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={thumbUrl ?? url} alt="" className={cn('object-cover', className)} loading="lazy" />;
}
