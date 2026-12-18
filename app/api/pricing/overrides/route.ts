import { ok } from '@/lib/server/http';
import { getDb } from '@/lib/server/db';

/** Public: admin per-model price overrides, so the browser preview matches the server charge exactly. Prices only. */
export async function GET() {
  const out: Record<string, { perUnit?: number; enabled?: boolean }> = {};
  for (const [slug, o] of getDb().modelOverrides) out[slug] = { perUnit: o.perUnit, enabled: o.enabled };
  return ok({ overrides: out });
}
