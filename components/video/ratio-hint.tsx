'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { models as allModels, type ModelDef } from '@/lib/catalog/models';
import { modelAvailable, modelHidden, useCatalog, useFeature, type CatalogData } from '@/lib/api/catalog';
import { isCreateModel } from './create-panel';

/** Ratios people ask for that not every video model makes. 4:5 (Instagram feed) no video model makes today: 3:4 is the nearest. */
const WANTED = ['1:1', '3:4'] as const;
/** With a start frame these follow the frame's shape (the adapter sends `adaptive`), so the picked ratio would not apply. */
export const FOLLOWS_START_FRAME = new Set(['minimax-h3', 'happywan']);

/**
 * Models that make `ratio`, for the "want 1:1?" suggestions: enabled for this account, not hidden, able to do what the
 * user set up (a start frame needs image-to-video), best first. Pure: tested in tests/unit/aspect-ratios.test.ts.
 */
export function modelsFor(ratio: string, current: ModelDef, opts: { catalog?: CatalogData; needsImage: boolean; limit?: number }): ModelDef[] {
  return allModels
    .filter((m) => isCreateModel(m) && m.slug !== current.slug && m.aspectRatios.includes(ratio))
    .filter((m) => !m.comingSoon && modelAvailable(opts.catalog, m.slug, m.enabled) && !modelHidden(opts.catalog, m) && !m.supersededBy)
    .filter((m) => !opts.needsImage || (m.capabilities.includes('image-to-video') && !FOLLOWS_START_FRAME.has(m.slug)))
    .sort((a, b) => a.order - b.order)
    .slice(0, opts.limit ?? 3);
}

/** Under the ratio picker: what this model makes, and which models make the ratios it does not (one tap to switch). */
export function RatioHint({ model, hasImage, onPick }: { model: ModelDef; hasImage: boolean; onPick: (slug: string, aspect: string) => void }) {
  const t = useTranslations('video.ratioHint');
  const catalog = useCatalog();
  const on = useFeature('studio.ratio_hint');
  const own = model.aspectRatios.filter((r) => r !== 'auto');
  if (!on || !own.length) return null;
  const missing = WANTED.filter((r) => !own.includes(r));
  return (
    <div className="mt-2 space-y-1.5 t-caption text-text-muted" data-testid="ratio-hint">
      {own.length <= 3 ? <p>{t('only', { model: model.name })} <span dir="ltr" className="text-text">{own.join(' · ')}</span></p> : null}
      {missing.map((r) => {
        const alts = modelsFor(r, model, { catalog: catalog.data, needsImage: hasImage });
        if (!alts.length) return null;
        return (
          <div key={r} className="flex flex-wrap items-center gap-1.5" data-testid={`ratio-alt-${r.replace(':', 'x')}`}>
            <span>{r === '3:4' ? t('want45') : t('want', { ratio: r })}</span>
            {alts.map((m) => (
              <button
                key={m.slug}
                type="button"
                onClick={() => onPick(m.slug, r)}
                className="inline-flex min-h-[44px] items-center rounded-sm bg-surface-3 px-2.5 text-text transition-colors hover:bg-surface-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text/40 md:min-h-8"
                aria-label={t('switch', { model: m.name, ratio: r })}
              >
                {m.name}
              </button>
            ))}
          </div>
        );
      })}
      {!missing.includes('3:4') ? <p>{t('no45')}</p> : null}
    </div>
  );
}
