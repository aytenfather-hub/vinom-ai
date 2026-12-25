import { defaultPriceTable } from '@/config/price-table';
import { models } from '@/lib/catalog/models';
import type { LiveCatalog } from '@/lib/server/gen/catalog';

/** Demo mode (no database): every model the code ships, priced by the code's own table. */
export function demoLiveCatalog(): LiveCatalog {
  return { table: defaultPriceTable, models: Object.fromEntries(models.map((m) => [m.slug, { enabled: !m.comingSoon }])) as unknown as LiveCatalog['models'], at: Date.now() };
}
