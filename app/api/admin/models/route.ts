import { ok, latency, withAdmin } from '@/lib/server/http';
import { allModelSlugs, effectiveModel } from '@/lib/server/admin';
import { CREDIT_USD } from '@/config/pricing';
import { isRealData } from '@/lib/env';
import { adminModels } from '@/lib/server/gen/admin';

/** GET /api/admin/models — catalog + pricing + admin overrides, with computed margin. */
export const GET = withAdmin(async () => {
  if (isRealData()) return ok(await adminModels());
  await latency();
  const items = allModelSlugs().map(effectiveModel).sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
  return ok({ items, creditUsd: CREDIT_USD });
}, { real: true });
