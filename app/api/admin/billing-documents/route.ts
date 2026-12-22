import { ok, withAdmin } from '@/lib/server/http';
import { createServiceClient } from '@/lib/supabase/admin';
import { internalUserIds } from '@/lib/server/billing/internal';

/** GET /api/admin/billing-documents?q= — every invoice and credit note (admin, 2FA); internal accounts only when searched for. */
export const GET = withAdmin(
  async (_admin, req) => {
    const q = (new URL(req.url).searchParams.get('q') ?? '').trim().slice(0, 40);
    let query = createServiceClient()
      .from('billing_documents')
      .select('id, kind, number, user_id, issued_at, currency, total_minor, livemode, original_id, snapshot->customer->>email')
      .order('issued_at', { ascending: false })
      .limit(200);
    if (q) query = query.ilike('number', `%${q.replace(/[%_]/g, '')}%`);
    const [{ data, error }, internal] = await Promise.all([query, q ? Promise.resolve(new Set<string>()) : internalUserIds()]);
    if (error) throw error;
    // the internal (owner) account is not a sale: left out of the list, still found by its number
    return ok({ documents: (data ?? []).filter((d) => !internal.has(d.user_id)) });
  },
  { real: true },
);
