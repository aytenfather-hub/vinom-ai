import { ok, withUser } from '@/lib/server/http';
import { createServiceClient } from '@/lib/supabase/admin';

/** GET /api/billing/documents — the signed-in user's own order records and refund records (newest first), with Stripe's receipt link. */
export const GET = withUser(
  async (user) => {
    const { data, error } = await createServiceClient()
      .from('billing_documents')
      .select('id, kind, number, issued_at, currency, total_minor, livemode, original_id, receipt_url:snapshot->>receiptUrl')
      .eq('user_id', user.id)
      .order('issued_at', { ascending: false })
      .limit(200);
    if (error) throw error;
    return ok({ documents: data ?? [] });
  },
  { real: true },
);
