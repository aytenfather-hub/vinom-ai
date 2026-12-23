'use client';
import { defaultPriceTable, type PriceTable } from '@/config/price-table';
import type { ModelDef } from '@/lib/catalog/models';
import { codeOpen, type IsOpen } from '@/lib/catalog/tool-prices';
import { modelHidden, useCatalog, type CatalogData } from './catalog';

/**
 * Prices in the app: the live price table from /api/catalog (the one the server charges with), the code table until it
 * loads. Kept apart from ./catalog so pages that only need the switches (home) don't load the pricing code.
 */
export function useDisplayTable(): PriceTable {
  return useCatalog().data?.table ?? defaultPriceTable;
}

/** Models a customer can pick right now, by the live switches (the code catalog until they load). */
export const catalogOpen = (c: CatalogData | undefined): IsOpen =>
  c ? (m: ModelDef) => !m.utility && !m.comingSoon && c.models[m.slug]?.enabled === true && !c.models[m.slug]?.comingSoon && !modelHidden(c, m) : codeOpen;
