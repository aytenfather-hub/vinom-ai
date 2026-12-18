import { NextResponse } from 'next/server';
import { isRealData } from '@/lib/env';
import { defaultPriceTable } from '@/config/price-table';
import { models } from '@/lib/catalog/models';
import { liveCatalog } from '@/lib/server/gen/catalog';

/**
 * GET /api/catalog — live model switches + prices, so the studio's cost preview uses exactly the numbers
 * the server will charge (the server still recomputes every price itself). Public: prices are not secret.
 */
export async function GET() {
  if (!isRealData()) {
    return NextResponse.json({
      table: defaultPriceTable,
      models: Object.fromEntries(models.map((m) => [m.slug, { enabled: m.enabled && !m.comingSoon, comingSoon: !!m.comingSoon }])),
    });
  }
  const live = await liveCatalog();
  return NextResponse.json(
    {
      table: live.table,
      models: Object.fromEntries(Object.values(live.models).map((m) => [m.slug, { enabled: m.enabled && !m.comingSoon, comingSoon: m.comingSoon }])),
    },
    { headers: { 'Cache-Control': 'public, max-age=30' } },
  );
}
