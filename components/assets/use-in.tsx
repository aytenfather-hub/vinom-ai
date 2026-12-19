'use client';
import { useTranslations } from 'next-intl';
import { ArrowRight, Clapperboard, Eraser, Film, Maximize2, PenLine } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { useFeature } from '@/lib/api/catalog';
import type { Asset } from '@/lib/types';

type Target = { id: string; href: string; icon: React.ComponentType<{ className?: string }> };

/** Where a library file can go next. Links carry the file's own (signed) link or its id; the server re-checks ownership. */
export function useInTargets(a: Pick<Asset, 'id' | 'kind' | 'url'>, editorOn: boolean): Target[] {
  const remote = a.url.startsWith('data:') ? '' : encodeURIComponent(a.url);
  if (a.kind === 'image') {
    return remote ? [
      { id: 'animate', href: `/app/video?start=${remote}`, icon: Film },
      { id: 'editWords', href: `/app/image?ref=${remote}`, icon: PenLine },
      { id: 'upscale', href: `/app/edit/upscale-image?src=${remote}`, icon: Maximize2 },
      { id: 'removeBg', href: `/app/edit/remove-bg?src=${remote}`, icon: Eraser },
    ] : [];
  }
  if (a.kind === 'video' && editorOn) return [{ id: 'editor', href: `/app/editor?asset=${a.id}`, icon: Clapperboard }];
  return [];
}

/** «استعمل في…» (flag `brain.library`): one tap from a library file to the studio that uses it. Shown in the file's detail panel. */
export function UseIn({ asset }: { asset: Pick<Asset, 'id' | 'kind' | 'url'> }) {
  const on = useFeature('brain.library');
  const editorOn = useFeature('studio.video_editor');
  const t = useTranslations('assets.useIn');
  const targets = useInTargets(asset, editorOn);
  if (!on || !targets.length) return null;
  return (
    <section className="space-y-2 rounded-md border border-line bg-surface-1 p-3" aria-labelledby="use-in-title" data-testid="asset-use-in">
      <h3 id="use-in-title" className="t-label text-text">{t('title')}</h3>
      <div className="flex flex-wrap gap-2">
        {targets.map(({ id, href, icon: Icon }) => (
          <Link key={id} href={href} className="inline-flex items-center gap-1.5 rounded-md bg-surface-2 px-3 py-1.5 t-caption text-text hover:bg-surface-3" data-testid={`use-in-${id}`}>
            <Icon className="size-3.5" />{t(id)}<ArrowRight className="size-3 rtl:-scale-x-100" />
          </Link>
        ))}
      </div>
    </section>
  );
}
