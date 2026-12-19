import 'server-only';
import { createServiceClient } from '@/lib/supabase/admin';
import { defaultPriceTable, type ModelPrice, type PriceTable, type ResPrices, type ToolPrice } from '@/config/price-table';

/**
 * Live catalog (real mode): which models are switched on and what they cost, from `models` + `pricing_rules`.
 * Admins change both from /admin/models without a deploy. Cached ~30 s per server process; the code
 * table (config/price-table.ts) supplies anything the database does not override.
 */
export interface LiveModel {
  slug: string;
  enabled: boolean;
  comingSoon: boolean;
}
export interface LiveCatalog {
  table: PriceTable;
  models: Record<string, LiveModel>;
  at: number;
}

const TTL_MS = 10_000; // the process that saves a change clears it at once; others catch up within seconds
const g = globalThis as unknown as { __vinomCatalog?: LiveCatalog };

export function invalidateCatalog() {
  g.__vinomCatalog = undefined;
}

export async function liveCatalog(): Promise<LiveCatalog> {
  const hit = g.__vinomCatalog;
  if (hit && Date.now() - hit.at < TTL_MS) return hit;
  const sb = createServiceClient();
  const [models, rules] = await Promise.all([
    sb.from('models').select('slug, enabled, coming_soon'),
    sb.from('pricing_rules').select('tool, model_slug, unit, credits_per_unit, provider_usd_per_unit, multipliers, active'),
  ]);
  if (models.error) throw models.error;
  if (rules.error) throw rules.error;

  const modelBase: Record<string, ModelPrice> = { ...defaultPriceTable.modelBase };
  const toolBase: Record<string, ToolPrice> = { ...defaultPriceTable.toolBase };
  for (const r of rules.data ?? []) {
    if (r.active === false) continue;
    if (r.tool === 'model' && r.model_slug) {
      const base = defaultPriceTable.modelBase[r.model_slug];
      const res = ((r.multipliers as { res?: ResPrices } | null)?.res) ?? base?.res;
      modelBase[r.model_slug] = {
        ...(base ?? { real: true }),
        perUnit: r.credits_per_unit,
        providerUsdPerUnit: Number(r.provider_usd_per_unit),
        unit: (r.unit as ModelPrice['unit']) ?? base?.unit ?? 'image',
        ...(res && Object.keys(res).length ? { res } : {}),
      };
    } else if (!r.model_slug) {
      const base = defaultPriceTable.toolBase[r.tool];
      toolBase[r.tool] = { ...(base ?? { unit: 'job' }), perUnit: r.credits_per_unit, providerUsdPerUnit: Number(r.provider_usd_per_unit), unit: (r.unit as ToolPrice['unit']) ?? base?.unit ?? 'job' };
    }
  }
  const live: LiveCatalog = {
    table: { modelBase, toolBase },
    models: Object.fromEntries((models.data ?? []).map((m) => [m.slug, { slug: m.slug, enabled: m.enabled, comingSoon: m.coming_soon }])),
    at: Date.now(),
  };
  g.__vinomCatalog = live;
  return live;
}
