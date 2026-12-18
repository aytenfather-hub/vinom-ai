'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Clapperboard, ImageIcon } from 'lucide-react';
import { GenArt } from '@/components/media/gen-art';
import { Badge, DemoTag } from '@/components/ui/badge';
import { pickImage, pickVideo } from '@/lib/samples';
import { cn, l10n } from '@/lib/utils';
import type { PublicPreset } from './preset-types';

/**
 * Preset tile: deterministic GenArt cover; on hover (desktop) a locally-generated sample clip/image
 * fades in. Media is only mounted while hovered/focused so 48 tiles never load 48 videos.
 */
export function PresetCard({ preset, categoryLabel, onOpen }: { preset: PublicPreset; categoryLabel: string; onOpen: (p: PublicPreset) => void }) {
  const t = useTranslations('presets');
  const tc = useTranslations('common');
  const locale = useLocale();
  const [active, setActive] = React.useState(false);
  const [ready, setReady] = React.useState(false);
  const name = l10n(preset.name, locale);
  const video = preset.kind === 'video' ? pickVideo('4:5', preset.seed) : null;
  const image = preset.kind === 'image' ? pickImage('4:5', preset.seed) : null;

  const on = () => setActive(true);
  const off = () => { setActive(false); setReady(false); };

  return (
    <button
      type="button"
      onClick={() => onOpen(preset)}
      onMouseEnter={on}
      onMouseLeave={off}
      onFocus={on}
      onBlur={off}
      className="group/preset relative block w-full overflow-hidden rounded-md text-start outline-none focus-visible:ring-2 focus-visible:ring-ultra"
      aria-label={t('openPreset', { name })}
      data-testid="preset-card"
    >
      <GenArt seed={preset.seed} className="aspect-[4/5] w-full" rounded={false} />
      {active && video ? (
        <video
          src={video.file}
          poster={video.poster}
          muted
          loop
          playsInline
          autoPlay
          onPlaying={() => setReady(true)}
          className={cn('absolute inset-0 size-full object-cover transition-opacity duration-300', ready ? 'opacity-100' : 'opacity-0')}
          aria-hidden
        />
      ) : null}
      {active && image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={image.file} alt="" onLoad={() => setReady(true)} className={cn('absolute inset-0 size-full object-cover transition-opacity duration-300', ready ? 'opacity-100' : 'opacity-0')} />
      ) : null}
      <span aria-hidden className="absolute inset-x-0 bottom-0 h-1/2 bg-[linear-gradient(to_top,var(--scrim),transparent)]" />
      <span className="absolute inset-x-2 top-2 flex items-start justify-between gap-1">
        <span className="flex flex-wrap gap-1">
          {preset.isNew ? <Badge variant="new">{tc('new')}</Badge> : null}
          <DemoTag label={tc('demo')} />
        </span>
        <span className="grid size-7 shrink-0 place-items-center rounded-sm bg-scrim text-bone backdrop-blur-sm" title={preset.kind === 'video' ? tc('video') : tc('image')}>
          {preset.kind === 'video' ? <Clapperboard className="size-3.5" /> : <ImageIcon className="size-3.5" />}
          <span className="sr-only">{preset.kind === 'video' ? tc('video') : tc('image')}</span>
        </span>
      </span>
      <span className="absolute inset-x-3 bottom-3 block">
        <span className="block truncate text-[14px] font-semibold text-bone">{name}</span>
        <span className="block truncate t-caption text-bone/75">{categoryLabel}</span>
      </span>
    </button>
  );
}
