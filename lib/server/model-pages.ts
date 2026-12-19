import 'server-only';
import { isRealData } from '@/lib/env';
import { featureOn } from '@/lib/server/gen/agents';
import { liveCatalog, type LiveCatalog } from '@/lib/server/gen/catalog';
import { listExplore } from '@/lib/server/gen/explore-real';
import type { ModelDef } from '@/lib/catalog/models';
import type { ExploreItem } from '@/lib/types';

/**
 * Live data for the public model pages (flag `models.pages`, off by default). While the flag is off — or in the demo,
 * or if the database cannot be read — the pages stay exactly as before (code catalog, demo samples).
 */
export async function modelPagesLive(): Promise<LiveCatalog | null> {
  if (!isRealData()) return null;
  try {
    if (!(await featureOn('models.pages'))) return null;
    return await liveCatalog();
  } catch {
    return null;
  }
}

/** Live: a model nobody can use right now is shown as coming soon; an old version replaced by a live newer one is hidden. */
export const liveSoon = (live: LiveCatalog, m: ModelDef) => !!m.comingSoon || live.models[m.slug]?.enabled !== true;
export const liveHidden = (live: LiveCatalog, m: ModelDef) => !!(m.supersededBy && live.models[m.slug]?.enabled !== true && live.models[m.supersededBy]?.enabled === true);

/** Real examples: what people published with this model (newest first). */
export async function realExamples(slug: string, limit = 6): Promise<ExploreItem[]> {
  try {
    const r = await listExplore(new URLSearchParams({ model: slug, limit: String(limit) }));
    return r.items;
  } catch {
    return [];
  }
}
