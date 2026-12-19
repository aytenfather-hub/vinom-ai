import 'server-only';
import { createServiceClient } from '@/lib/supabase/admin';

/**
 * One server-side cache of `feature_flags` for every reader (featureOn, flagOn). It used to be two caches on the
 * same global with different shapes: whichever filled it first made the other read every flag as off.
 * Short TTL so a switch in Admin reaches every server process within seconds; the process that saved it
 * clears the cache at once.
 */
export const FLAG_TTL_MS = 5_000;
export type FlagEntry = { enabled: boolean; pct: number };
const g = globalThis as unknown as { __vinomFlagCache?: { at: number; map: Map<string, FlagEntry> } };

export function invalidateFlags() {
  g.__vinomFlagCache = undefined;
}

export async function flagMap(): Promise<Map<string, FlagEntry>> {
  const hit = g.__vinomFlagCache;
  if (hit && Date.now() - hit.at < FLAG_TTL_MS) return hit.map;
  const { data, error } = await createServiceClient().from('feature_flags').select('key, enabled, rollout_pct');
  if (error && hit) return hit.map; // keep the last good copy on a read error
  const map = new Map((data ?? []).map((f) => [f.key as string, { enabled: f.enabled === true, pct: Number(f.rollout_pct ?? 0) }]));
  g.__vinomFlagCache = { at: Date.now(), map };
  return map;
}
