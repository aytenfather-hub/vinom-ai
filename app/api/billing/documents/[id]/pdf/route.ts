import { fail, withUser } from '@/lib/server/http';
import { rateLimit } from '@/lib/server/rate-limit';
import { createServiceClient } from '@/lib/supabase/admin';
import { docFromRow } from '@/lib/server/billing/service';
import { renderBillingPdf } from '@/lib/server/billing/pdf';

/** GET /api/billing/documents/:id/pdf — the PDF, rebuilt from the stored snapshot. Owner or admin only. */
export const GET = withUser<{ params: Promise<{ id: string }> }>(
  async (user, _req, ctx) => {
    const { id } = await ctx.params;
    if (!/^[0-9a-f-]{36}$/.test(id)) return fail(404, 'not_found');
    if (!(await rateLimit('billing:pdf', user.id))) return fail(429, 'rate_limited');
    const sb = createServiceClient();
    const { data: row } = await sb.from('billing_documents').select('*').eq('id', id).maybeSingle();
    if (!row || (row.user_id !== user.id && user.role !== 'admin')) return fail(404, 'not_found');
    const original = row.original_id ? (await sb.from('billing_documents').select('number, issued_at').eq('id', row.original_id).maybeSingle()).data : null;
    const pdf = await renderBillingPdf(docFromRow(row, original));
    return new Response(Buffer.from(pdf), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="${row.number}.pdf"`,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  },
  { real: true },
);
