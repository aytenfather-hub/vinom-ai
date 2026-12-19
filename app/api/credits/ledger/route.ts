import { ok, withUser } from '@/lib/server/http';
import { getDb } from '@/lib/server/db';
import { isRealData } from '@/lib/env';
import { createServiceClient } from '@/lib/supabase/admin';
import type { LedgerEntry, LedgerKind } from '@/lib/types';

/** GET /api/credits/ledger?kind=spend&limit=50 */
export const GET = withUser(async (user, req) => {
  const url = new URL(req.url);
  const kind = url.searchParams.get('kind');
  const limit = Math.min(500, Math.max(1, Number(url.searchParams.get('limit') ?? 200) || 200));
  if (isRealData()) {
    let q = createServiceClient().from('credit_ledger').select('id, user_id, kind, amount, balance_after, status, description, ref, created_at').eq('user_id', user.id).order('created_at', { ascending: false }).limit(limit);
    if (kind && KINDS.has(kind)) q = q.eq('kind', kind as LedgerKind);
    const { data, error } = await q;
    if (error) throw error;
    const items: LedgerEntry[] = (data ?? []).map((r) => ({ id: r.id, userId: r.user_id, kind: r.kind as LedgerKind, amount: r.amount, balanceAfter: r.balance_after, status: r.status, description: r.description ?? '', ref: r.ref ?? undefined, createdAt: r.created_at }));
    return ok({ items });
  }
  const rows = getDb().ledger
    .filter((l) => l.userId === user.id && (!kind || l.kind === kind))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, limit);
  return ok({ items: rows });
}, { real: true });

const KINDS = new Set(['purchase', 'subscription', 'spend', 'refund', 'referral', 'admin_adjust', 'bonus', 'daily_grant']);
