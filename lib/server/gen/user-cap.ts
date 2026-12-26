import 'server-only';
import { createServiceClient } from '@/lib/supabase/admin';
import { siteHost } from '@/lib/server/flags';

/**
 * A spending cap for one account on one site (owner request: the QA account may spend at most 300 credits on
 * staging). Checked on the server before the charge; the job is refused, with no charge, when it would pass the cap.
 * Spent = every generation of that account since `since` that was not refunded (a failed job is refunded).
 */
export type CapRow = { cap_credits: number; since: string; site: string | null };

/** The cap row that applies on this site: the one for this site's host first, else one for every site. Pure, tested. */
export function capFor(rows: CapRow[], host: string): CapRow | null {
  return rows.find((r) => r.site && r.site.toLowerCase() === host) ?? rows.find((r) => !r.site) ?? null;
}

/** Would `cost` more credits pass the cap? Pure, tested. */
export const overCap = (cap: number, spent: number, cost: number) => spent + cost > cap;

export async function checkUserCap(userId: string, cost: number): Promise<{ ok: true } | { ok: false; cap: number; spent: number }> {
  const sb = createServiceClient();
  const { data, error } = await sb.from('user_spend_caps' as never).select('cap_credits, since, site').eq('user_id', userId);
  if (error || !data?.length) return { ok: true };
  const row = capFor(data as unknown as CapRow[], siteHost());
  if (!row) return { ok: true };
  const { data: gens, error: gErr } = await sb.from('generations').select('cost').eq('user_id', userId).eq('refunded', false).gte('created_at', row.since);
  // the cap is a safety limit: if the spend cannot be read, refuse rather than spend past it
  if (gErr) return { ok: false, cap: row.cap_credits, spent: row.cap_credits };
  const spent = (gens ?? []).reduce((n, g) => n + Number(g.cost ?? 0), 0);
  return overCap(row.cap_credits, spent, cost) ? { ok: false, cap: row.cap_credits, spent } : { ok: true };
}
