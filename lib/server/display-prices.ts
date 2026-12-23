import 'server-only';
import { integrations, isRealData } from '@/lib/env';
import { liveCatalog, type LiveCatalog } from '@/lib/server/gen/catalog';
import { liveHidden, liveSoon } from '@/lib/server/model-pages';
import { defaultPriceTable, type PriceTable } from '@/config/price-table';
import { codeOpen, toolFromCost, type IsOpen } from '@/lib/catalog/tool-prices';
import { tools } from '@/lib/catalog/tools';

/**
 * The prices pages show: the live price table (`pricing_rules`, the one the server charges with) and the live model
 * switches. With no database (demo, the staging preview) or when it fails to answer: the code table, which is what
 * the database is seeded with.
 */
export async function displayTable(): Promise<{ table: PriceTable; live: LiveCatalog | null }> {
  if (!isRealData() || !integrations().supabase) return { table: defaultPriceTable, live: null };
  try {
    const live = await liveCatalog();
    return { table: live.table, live };
  } catch {
    return { table: defaultPriceTable, live: null };
  }
}

/** Models a customer can use right now (live switches when there is a database). */
export const liveOpen = (live: LiveCatalog | null): IsOpen =>
  live ? (m) => !m.utility && !liveSoon(live, m) && !liveHidden(live, m) : codeOpen;

/** "from ✦ N" of every tool card, by slug (quote() on the live table). */
export async function toolPrices(): Promise<Record<string, number>> {
  const { table, live } = await displayTable();
  const open = liveOpen(live);
  return Object.fromEntries(tools.map((t) => [t.slug, toolFromCost(t.slug, table, open)]));
}

/** Per-unit price of every model (live table), by slug. */
export async function modelUnitPrices(): Promise<Record<string, number>> {
  const { table } = await displayTable();
  return Object.fromEntries(Object.entries(table.modelBase).map(([slug, b]) => [slug, Number(b.perUnit)]));
}
