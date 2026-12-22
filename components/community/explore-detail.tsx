'use client';
import * as React from 'react';
import { ViewTransition } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Check, Copy, Link2, Repeat2 } from 'lucide-react';
import { toast } from 'sonner';
import { Link } from '@/i18n/navigation';
import { MediaTile } from '@/components/media/media-tile';
import { GenArt } from '@/components/media/gen-art';
import { Button } from '@/components/ui/button';
import { Avatar } from '@/components/ui/avatar';
import { DemoTag } from '@/components/ui/badge';
import { getModel } from '@/lib/catalog/models';
import { fmtDate } from '@/lib/utils';
import type { ExploreItem } from '@/lib/types';
import { AiBadge } from '@/components/media/ai-badge';
import { LikeButton } from './like-button';
import { exploreVtName } from './explore-card';
import { ReportButton } from './report-button';

/** Studio deep link that reproduces an item: prompt + model + aspect ratio (+ duration / resolution). */
export function recreateHref(item: ExploreItem) {
  const p = new URLSearchParams({ prompt: item.prompt, model: item.model });
  const ar = item.params.aspectRatio;
  if (typeof ar === 'string' && item.kind !== 'audio') p.set('ar', ar);
  if (item.kind === 'video' && item.params.duration) p.set('duration', String(item.params.duration));
  if (typeof item.params.resolution === 'string' && item.kind !== 'audio') p.set('resolution', item.params.resolution);
  return `/app/${item.kind}?${p.toString()}`;
}

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function ExploreHero({ item }: { item: ExploreItem }) {
  return (
    <ViewTransition name={exploreVtName(item.id)} share="auto" default="none">
      <div className="relative overflow-hidden rounded-lg border border-line bg-surface-1">
        <AiBadge full className="absolute start-3 top-3 z-10" />
        {item.kind === 'audio' ? (
          <GenArt seed={item.id} rounded={false} className="aspect-video w-full">
            <div className="flex aspect-video items-end p-4 sm:p-6">
              <audio src={item.url} controls preload="metadata" className="w-full" aria-label={item.title} />
            </div>
          </GenArt>
        ) : (
          <div className="grid max-h-[78dvh] place-items-center bg-surface-2">
            <MediaTile
              kind={item.kind}
              src={item.url}
              poster={item.thumbUrl}
              width={item.width}
              height={item.height}
              alt={item.title}
              controls={item.kind === 'video'}
              fit="contain"
              rounded={false}
              priority
              className="max-h-[78dvh] w-full"
              mediaClassName="max-h-[78dvh]"
            />
          </div>
        )}
      </div>
    </ViewTransition>
  );
}

export function ExploreDetailPanel({ item }: { item: ExploreItem }) {
  const t = useTranslations('explore');
  const tc = useTranslations('common');
  const locale = useLocale();
  const [copied, setCopied] = React.useState(false);
  const model = getModel(item.model);

  const onCopyPrompt = async () => {
    if (await copyText(item.prompt)) {
      setCopied(true);
      toast.success(t('promptCopied'));
      setTimeout(() => setCopied(false), 1600);
    } else toast.error(tc('errorGeneric'));
  };
  const onShare = async () => {
    const url = window.location.href;
    if (await copyText(url)) toast.success(t('linkCopied'));
    else toast.error(tc('errorGeneric'));
  };

  const chips: { label: string; value: string }[] = [];
  if (model) chips.push({ label: t('model'), value: model.name });
  const { aspectRatio, resolution, duration, sound } = item.params as { aspectRatio?: string; resolution?: string; duration?: number; sound?: boolean };
  if (aspectRatio && item.kind !== 'audio') chips.push({ label: t('aspectRatio'), value: aspectRatio });
  if (resolution && item.kind !== 'audio') chips.push({ label: t('resolution'), value: resolution });
  if (item.kind !== 'image' && (duration || item.durationSec)) chips.push({ label: t('duration'), value: `${Math.round(Number(duration ?? item.durationSec))}s` });
  if (item.kind === 'video' && typeof sound === 'boolean') chips.push({ label: t('sound'), value: sound ? tc('on') : tc('off') });
  if (item.kind !== 'audio') chips.push({ label: t('size'), value: `${item.width}×${item.height}` });

  return (
    <div className="flex min-w-0 flex-col gap-5 lg:sticky lg:top-24">
      <div className="flex flex-wrap items-center gap-2">
        <span className="t-caption text-text-muted">{t(`kind.${item.kind}`)}</span>
        <span aria-hidden className="text-text-muted">·</span>
        <time dateTime={item.createdAt} className="t-caption text-text-muted">{fmtDate(item.createdAt, locale)}</time>
        <DemoTag label={tc('demo')} />
      </div>
      <h1 className="t-display-m text-balance break-words">{item.title}</h1>

      <Link href={`/u/${item.author.username}`} className="flex items-center gap-3 rounded-md border border-line bg-surface-1 p-3 transition-colors hover:bg-surface-2" data-testid="explore-author">
        <Avatar seed={item.author.avatarSeed} name={item.author.displayName} size={40} />
        <span className="min-w-0 flex-1">
          <span className="block truncate t-label text-text">{item.author.displayName}</span>
          <span className="block truncate t-caption text-text-muted" dir="ltr">@{item.author.username}</span>
        </span>
        <span className="shrink-0 t-caption text-text-muted">{t('viewProfile')}</span>
      </Link>

      <div className="rounded-md border border-line bg-surface-1">
        <div className="flex items-center justify-between gap-2 border-b border-line px-3 py-2">
          <span className="t-label text-text-muted">{t('prompt')}</span>
          <Button variant="ghost" size="sm" onClick={onCopyPrompt} data-testid="explore-copy-prompt" aria-label={t('copyPrompt')}>
            {copied ? <Check /> : <Copy />}
            {copied ? tc('copied') : tc('copy')}
          </Button>
        </div>
        <p className="whitespace-pre-wrap break-words px-3 py-3 t-body text-text" dir="auto">{item.prompt}</p>
      </div>

      {chips.length ? (
        <dl className="flex flex-wrap gap-2">
          {chips.map((c) => (
            <div key={c.label} className="flex items-center gap-1.5 rounded-sm border border-line bg-surface-2 px-2.5 py-1.5">
              <dt className="t-caption text-text-muted">{c.label}</dt>
              <dd className="font-mono text-[12px] text-text" dir="ltr">{c.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <Button asChild variant="primary" size="lg" className="flex-1 sm:flex-none">
          <Link href={recreateHref(item)} data-testid="explore-recreate"><Repeat2 />{t('recreate')}</Link>
        </Button>
        <LikeButton id={item.id} liked={item.liked} likes={item.likes} variant="button" />
        <Button variant="secondary" onClick={onShare} data-testid="explore-share"><Link2 />{tc('share')}</Button>
        <ReportButton target={{ generationId: item.id }} ownerUsername={item.author.username} variant="icon" />
      </div>
      <p className="t-caption text-text-muted">{t('recreateHint')}</p>
    </div>
  );
}
