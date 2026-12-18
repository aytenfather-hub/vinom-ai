'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { Check, Heart, Music, Upload } from 'lucide-react';
import { MediaTile } from '@/components/media/media-tile';
import { GenArt } from '@/components/media/gen-art';
import { cn, fmtBytes, fmtDuration } from '@/lib/utils';
import type { Asset } from '@/lib/types';

export const TRASH_DAYS = 30;
export function trashDaysLeft(a: Asset) {
  if (!a.trashedAt) return null;
  const elapsed = Math.floor((Date.now() - Date.parse(a.trashedAt)) / 864e5);
  return Math.max(0, TRASH_DAYS - elapsed);
}

/** Square preview for an asset (no nested controls, safe inside a button). */
export function AssetPreview({ a, className }: { a: Asset; className?: string }) {
  if (a.kind === 'audio') {
    return (
      <GenArt seed={a.id} className={cn('grid aspect-square place-items-center', className)} rounded={false}>
        <span className="grid aspect-square w-full place-items-center"><span className="grid size-12 place-items-center rounded-full bg-scrim text-bone backdrop-blur-sm"><Music className="size-5" /></span></span>
      </GenArt>
    );
  }
  return <MediaTile kind={a.kind} src={a.url} poster={a.thumbUrl} className={cn('aspect-square size-full', className)} rounded={false} alt={a.name} />;
}

export function AssetCard({ a, selected, selecting, onToggle, onOpen, onFavorite }: {
  a: Asset; selected: boolean; selecting: boolean;
  onToggle: (e: React.MouseEvent | React.KeyboardEvent) => void; onOpen: () => void; onFavorite?: () => void;
}) {
  const t = useTranslations('assets');
  const days = trashDaysLeft(a);
  return (
    <figure className="group relative" data-testid="asset-card" data-id={a.id} data-selected={selected || undefined}>
      <div className={cn('relative overflow-hidden rounded-md border-2 bg-surface-2 transition-colors', selected ? 'border-ultra' : 'border-transparent')}>
        <button type="button" onClick={(e) => (selecting ? onToggle(e) : onOpen())} className="block w-full text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ultra" aria-label={t('card.open', { name: a.name })} data-testid="asset-open">
          <AssetPreview a={a} className={cn('transition-transform duration-200', selected && 'scale-[.96]')} />
        </button>
        <button
          type="button"
          role="checkbox"
          aria-checked={selected}
          aria-label={t('select.item', { name: a.name })}
          onClick={(e) => { e.stopPropagation(); onToggle(e); }}
          className={cn(
            'absolute start-2 top-2 grid size-7 place-items-center rounded-sm border transition-opacity focus-visible:opacity-100',
            selected ? 'border-ultra bg-ultra text-ink opacity-100' : 'border-bone/70 bg-scrim text-transparent backdrop-blur-sm',
            selecting ? 'opacity-100' : 'opacity-100 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100',
          )}
          data-testid="asset-check"
        >
          <Check className="size-4" strokeWidth={3} />
        </button>
        {onFavorite && !a.trashedAt ? (
          <button type="button" onClick={onFavorite} aria-pressed={a.favorite} aria-label={a.favorite ? t('card.unfavorite') : t('card.favorite')}
            className={cn('absolute end-2 top-2 grid size-8 place-items-center rounded-sm bg-scrim text-bone backdrop-blur-sm transition-opacity focus-visible:opacity-100',
              a.favorite ? 'opacity-100' : 'opacity-100 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100')}
            data-testid="asset-fav">
            <Heart className={cn('size-4', a.favorite && 'fill-current text-ember-ink')} />
          </button>
        ) : null}
        {days !== null ? (
          <span className={cn('absolute inset-x-2 bottom-2 rounded-sm bg-scrim px-2 py-1 text-center t-caption backdrop-blur-sm', days <= 3 ? 'text-warning' : 'text-bone')} data-testid="trash-days">
            {t('trash.daysLeft', { n: days })}
          </span>
        ) : a.durationSec ? (
          <span className="pointer-events-none absolute bottom-2 end-2 rounded-sm bg-scrim px-1.5 py-0.5 font-mono text-[11px] text-bone backdrop-blur-sm" dir="ltr">{fmtDuration(a.durationSec)}</span>
        ) : null}
      </div>
      <figcaption className="mt-1.5 min-w-0">
        <p className="[unicode-bidi:plaintext] rtl:text-right truncate t-caption text-text" title={a.name}>{a.name}</p>
        <p className="flex items-center gap-1 truncate t-caption text-text-muted">
          {a.source === 'upload' ? <Upload className="size-3 shrink-0" aria-hidden /> : null}
          <span>{t(`kind.${a.kind}`)}</span><span aria-hidden>·</span><span dir="ltr">{fmtBytes(a.sizeBytes)}</span>
        </p>
      </figcaption>
    </figure>
  );
}
