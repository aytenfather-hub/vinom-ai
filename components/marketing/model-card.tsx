import { useLocale, useTranslations } from 'next-intl';
import { AudioLines } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { Badge } from '@/components/ui/badge';
import { Credits } from '@/components/ui/spark';
import { MediaTile } from '@/components/media/media-tile';
import { GenArt } from '@/components/media/gen-art';
import { TiltCard } from '@/components/motion/tilt-static';
import { modelBase } from '@/config/price-table';
import type { ModelDef } from '@/lib/catalog/models';
import { sampleImages, sampleVideos } from '@/lib/samples';
import { cn, l10n } from '@/lib/utils';

/** The model strip's card: 260px on phones, 300px from 768px */
const MODEL_CARD_SIZES = '(min-width: 768px) 300px, 260px';

/** Cover media for a model (sample media; audio + coming-soon use generated art). */
export function ModelCover({ model, className, priority, sizes = MODEL_CARD_SIZES }: { model: ModelDef; className?: string; priority?: boolean; sizes?: string }) {
  if (model.comingSoon) {
    return <GenArt seed={model.seed} rounded={false} className={cn('size-full opacity-60 grayscale', className)} />;
  }
  if (model.kind === 'video') {
    const v = sampleVideos[(model.order * 3) % sampleVideos.length]; // distinct sample per model
    return <MediaTile kind="video" src={v.file} poster={v.poster} width={v.width} height={v.height} rounded={false} sizes={sizes} className={cn('size-full', className)} priority={priority} />;
  }
  if (model.kind === 'image') {
    const im = sampleImages[(model.order * 5 + 2) % sampleImages.length];
    return <MediaTile kind="image" src={im.file} width={im.width} height={im.height} rounded={false} sizes={sizes} className={cn('size-full', className)} priority={priority} />;
  }
  return (
    <GenArt seed={model.seed} rounded={false} className={cn('size-full', className)}>
      <span className="absolute inset-0 grid place-items-center">
        <span className="flex items-end gap-1" aria-hidden>
          {[10, 22, 34, 18, 40, 26, 14, 30, 20].map((h, i) => <span key={i} className="w-1.5 rounded-full bg-bone/80" style={{ height: h }} />)}
        </span>
      </span>
      <AudioLines className="absolute end-3 top-3 size-5 text-bone/80" aria-hidden />
    </GenArt>
  );
}

/** `perUnit`: the live price (lib/server/display-prices modelUnitPrices()); without it, the code table's. */
export function ModelPrice({ slug, className, withUnit = true, perUnit }: { slug: string; className?: string; withUnit?: boolean; perUnit?: number }) {
  const t = useTranslations('models');
  const base = modelBase[slug];
  if (!base) return <span className={cn('t-caption text-text-muted', className)}>{t('comingSoon')}</span>;
  return (
    <span className={cn('inline-flex items-baseline gap-1.5', className)}>
      <Credits value={perUnit ?? base.perUnit} className="text-ember-ink" />
      {withUnit ? <span className="t-caption text-text-muted">{t(`unit.${base.unit}`)}</span> : null}
    </span>
  );
}

export function ModelCard({ model, className, priority, perUnit }: { model: ModelDef; className?: string; priority?: boolean; perUnit?: number }) {
  const t = useTranslations('models');
  const locale = useLocale();
  const soon = !!model.comingSoon;
  return (
    <TiltCard className={cn('h-full rounded-lg', className)}>
      <Link
        href={`/models/${model.slug}`}
        data-testid={`model-card-${model.slug}`}
        className={cn('group flex h-full flex-col overflow-hidden rounded-lg border border-line bg-surface-1 transition-colors hover:bg-surface-2', soon && 'opacity-75')}
      >
        <div className="relative aspect-[16/10] overflow-hidden">
          <ModelCover model={model} priority={priority} />
          <div className="absolute start-3 top-3 flex flex-wrap gap-1">
            {soon ? <Badge variant="outline" className="bg-scrim text-bone backdrop-blur-sm">{t('comingSoon')}</Badge> : model.tags.map((tag) => (
              <Badge key={tag} variant={tag === 'new' ? 'new' : tag === 'pro' ? 'pro' : 'neutral'}>{t(`tags.${tag}`)}</Badge>
            ))}
          </div>
        </div>
        <div className="flex flex-1 flex-col gap-2 p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[16px] font-semibold leading-tight text-text">{model.name}</h3>
            <span className="shrink-0 t-caption text-text-muted max-sm:hidden">{t(`kind.${model.kind}`)}</span>
          </div>
          <p className="line-clamp-2 t-caption text-text-muted">{l10n(model.description, locale)}</p>
          <div className="mt-auto pt-2"><ModelPrice slug={model.slug} perUnit={perUnit} /></div>
        </div>
      </Link>
    </TiltCard>
  );
}
