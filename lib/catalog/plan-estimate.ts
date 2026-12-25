import { quote } from '@/config/pricing';
import { models, type ModelDef } from '@/lib/catalog/models';
import { typicalVideoRun } from '@/lib/catalog/price-examples';
import type { LiveCatalog } from '@/lib/server/gen/catalog';

// same rules as lib/server/model-pages (kept here so the browser-free helpers can be tested)
const liveSoon = (live: LiveCatalog, m: ModelDef) => !!m.comingSoon || live.models[m.slug]?.enabled !== true;
const liveHidden = (live: LiveCatalog, m: ModelDef) => !!(m.supersededBy && live.models[m.slug]?.enabled !== true && live.models[m.supersededBy]?.enabled === true);

const CTX = { planId: 'ultimate', planMaxResolution: '4K', planBoostIncluded: true } as const;

/** One typical run per model, priced by the same quote() the server charges with (live price table). */
export function typical(m: ModelDef, live: LiveCatalog): { label: string; silent?: boolean; total: number } | null {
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

export interface RunEstimate { name: string; label: string; total: number }
/**
 * The cheapest typical image run and video run among the models open now (not hidden, not «soon», not paused for
 * maintenance), priced by quote() from the live table: the plan cards turn a plan's credits into «up to ≈ N».
 */
export function cheapestRuns(live: LiveCatalog, paused: Set<string> = new Set()): { image?: RunEstimate; video?: RunEstimate } {
  const out: { image?: RunEstimate; video?: RunEstimate } = {};
  for (const m of models) {
    if ((m.kind !== 'image' && m.kind !== 'video') || m.utility || liveSoon(live, m) || liveHidden(live, m) || paused.has(m.slug)) continue;
    const p = typical(m, live);
    if (!p || p.total <= 0) continue;
    const cur = out[m.kind];
    if (!cur || p.total < cur.total) out[m.kind] = { name: m.name, label: p.label, total: p.total };
  }
  return out;
}

