import 'server-only';
import { createServiceClient } from '@/lib/supabase/admin';
import { siteUrl } from '@/lib/env';

/**
 * One server-side cache of `feature_flags` for every reader (featureOn, flagOn). It used to be two caches on the
 * same global with different shapes: whichever filled it first made the other read every flag as off.
 * Short TTL so a switch in Admin reaches every server process within seconds; the process that saved it
 * clears the cache at once.
 */
export const FLAG_TTL_MS = 5_000;
/** `users`: who has the switch on while it is off for everyone (feature_flag_users rows for this site) */
export type FlagEntry = { enabled: boolean; pct: number; users?: Set<string> };
const g = globalThis as unknown as { __vinomFlagCache?: { at: number; map: Map<string, FlagEntry> } };

export function invalidateFlags() {
  g.__vinomFlagCache = undefined;
}

export async function flagMap(): Promise<Map<string, FlagEntry>> {
  const hit = g.__vinomFlagCache;
  if (hit && Date.now() - hit.at < FLAG_TTL_MS) return hit.map;
  const { data, error } = await createServiceClient().from('feature_flags').select('key, enabled, rollout_pct');
  if (error && hit) return hit.map; // keep the last good copy on a read error
  const map: Map<string, FlagEntry> = new Map((data ?? []).map((f) => [f.key as string, { enabled: f.enabled === true, pct: Number(f.rollout_pct ?? 0) }]));
  // per-user rows (a test account on staging): a missing table or a read error only means "no list"
  const list = await createServiceClient().from('feature_flag_users' as never).select('flag_key, user_id, site').then((r) => (r.error ? [] : ((r.data ?? []) as unknown as FlagUserRow[])), () => []);
  for (const [key, ids] of flagUsersFor(list, siteHost())) { const f = map.get(key); if (f) f.users = ids; }
  g.__vinomFlagCache = { at: Date.now(), map };
  return map;
}

export type FlagUserRow = { flag_key: string; user_id: string; site: string | null };

/** This site's host (the staging host on staging, vinomai.com on the live site). */
export function siteHost(): string {
  try { return new URL(siteUrl()).host.toLowerCase(); } catch { return ''; }
}

/** The per-user rows that apply on this site (site null = every site), grouped by switch. Pure, tested. */
export function flagUsersFor(rows: FlagUserRow[], host: string): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  for (const r of rows) {
    if (r.site && r.site.toLowerCase() !== host) continue;
    if (!out.has(r.flag_key)) out.set(r.flag_key, new Set());
    out.get(r.flag_key)!.add(r.user_id);
  }
  return out;
}

/** The switches that are on for this user only through the per-user list (sent to the browser in /api/me). */
export async function userFlagKeys(userId: string): Promise<string[]> {
  const out: string[] = [];
  for (const [k, f] of await flagMap()) if (!f.enabled && f.users?.has(userId)) out.push(k);
  return out.sort();
}
