import { getLocale, getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { Credits } from '@/components/ui/spark';
import { models, type ModelDef } from '@/lib/catalog/models';
import { quote } from '@/config/pricing';
import type { LiveCatalog } from '@/lib/server/gen/catalog';
import { liveSoon, liveHidden } from '@/lib/server/model-pages';
import { typicalVideoRun } from '@/lib/catalog/price-examples';
import { l10n } from '@/lib/utils';

const CTX = { planId: 'ultimate', planMaxResolution: '4K', planBoostIncluded: true } as const;

/** One typical run per model, priced by the same quote() the server charges with (live price table). */
function typical(m: ModelDef, live: LiveCatalog): { label: string; silent?: boolean; total: number } | null {
  try {
    if (m.kind === 'image') {
      const res = m.resolutions.includes('1K') ? '1K' : m.resolutions[0];
      return { label: res, total: quote('image.create', { model: m.slug, resolution: res, numImages: 1 }, CTX, live.table).total };
    }
    if (m.kind !== 'video' || m.slug === 'wan-animate') return null;
    const run = typicalVideoRun(m, live.table);
    return { label: `${run.duration}s · ${run.resolution}`, silent: run.soundMatters, total: quote('video.create', { model: m.slug, duration: run.duration, resolution: run.resolution, sound: run.sound }, CTX, live.table).total };
  } catch {
    return null;
  }
}

/** Pricing page: price of a typical run for every model that is open now (flag `models.pages`). */
export async function ModelPrices({ live }: { live: LiveCatalog }) {
  const t = await getTranslations('pricing.models');
  const locale = await getLocale();
  const rows = models
    .filter((m) => (m.kind === 'image' || m.kind === 'video') && !m.utility && !liveSoon(live, m) && !liveHidden(live, m))
    .sort((a, b) => a.order - b.order)
    .map((m) => ({ m, p: typical(m, live) }))
    .filter((r): r is { m: ModelDef; p: { label: string; silent?: boolean; total: number } } => r.p !== null);
  return (
    <div className="overflow-x-auto rounded-lg border border-line" data-testid="model-prices">
      <table className="w-full t-body">
        <thead className="bg-surface-1 text-start t-label text-text-muted">
          <tr><th className="p-3 text-start">{t('model')}</th><th className="p-3 text-start">{t('kind')}</th><th className="p-3 text-start">{t('run')}</th><th className="p-3 text-end">{t('price')}</th></tr>
        </thead>
        <tbody>
          {rows.map(({ m, p }) => (
            <tr key={m.slug} className="border-t border-line">
              <td className="p-3"><Link href={`/models/${m.slug}`} className="t-label text-text hover:underline">{m.name}</Link><span className="block t-caption text-text-muted">{l10n(m.description, locale)}</span></td>
              <td className="p-3 t-caption text-text-muted">{t(`kinds.${m.kind}`)}</td>
              <td className="p-3 t-caption text-text-muted"><span dir="ltr" className="whitespace-nowrap">{p.label}</span>{p.silent ? <span className="block">{t('silent')}</span> : null}</td>
              <td className="p-3 text-end"><Credits value={p.total} className="text-ember-ink" /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
