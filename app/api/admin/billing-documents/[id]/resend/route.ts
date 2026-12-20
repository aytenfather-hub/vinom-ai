import { fail, ok, withAdmin } from '@/lib/server/http';
import { createServiceClient } from '@/lib/supabase/admin';
import { mailDocument } from '@/lib/server/billing/service';
import { auditReal } from '@/lib/server/gen/admin';

/** POST /api/admin/billing-documents/:id/resend — email the same document again to its customer. Audited. */
export const POST = withAdmin<{ params: Promise<{ id: string }> }>(
  async (admin, _req, ctx) => {
    const { id } = await ctx.params;
    if (!/^[0-9a-f-]{36}$/.test(id)) return fail(404, 'not_found');
    const sb = createServiceClient();
    const { data: row } = await sb.from('billing_documents').select('*').eq('id', id).maybeSingle();
    if (!row) return fail(404, 'not_found');
    const original = row.original_id ? (await sb.from('billing_documents').select('number, issued_at').eq('id', row.original_id).maybeSingle()).data : null;
    const [{ data: prof }, auth] = await Promise.all([sb.from('profiles').select('locale').eq('user_id', row.user_id).maybeSingle(), sb.auth.admin.getUserById(row.user_id)]);
    const to = auth.data.user?.email ?? (row.snapshot as { customer?: { email?: string } }).customer?.email ?? '';
    if (!to) return fail(409, 'no_email', 'This customer has no email address');
    // a resend is a new send on purpose: no idempotency key reuse within 24h
    await mailDocument({ ...row, id: `${row.id}:resend:${Date.now()}` }, original, prof?.locale === 'ar' ? 'ar' : 'en', to);
    await auditReal(admin, 'billing.document.resend', 'billing_document', row.id, { number: row.number });
    return ok({ ok: true });
  },
  { real: true },
);
