import { fail, withAdmin } from '@/lib/server/http';
import { isRealData } from '@/lib/env';
import { audit } from '@/lib/server/admin';
import { auditReal } from '@/lib/server/gen/admin';
import { rateLimit } from '@/lib/server/rate-limit';
import { loadOrderEvidence } from '@/lib/server/billing/evidence';
import { DEMO_EVIDENCE } from '@/lib/server/billing/evidence-demo';
import { renderEvidencePdf } from '@/lib/server/billing/evidence-pdf';

/** GET /api/admin/orders/:id/pdf — the evidence pack as a PDF (to send to Stripe or the bank in a dispute). Audited. */
export const GET = withAdmin<{ params: Promise<{ id: string }> }>(
  async (admin, _req, ctx) => {
    const { id } = await ctx.params;
    if (!/^[0-9a-f-]{36}$/.test(id)) return fail(404, 'not_found');
    const real = isRealData();
    if (real && !(await rateLimit('billing:pdf', admin.id))) return fail(429, 'rate_limited');
    const ev = real ? await loadOrderEvidence(id) : DEMO_EVIDENCE.find((e) => e.order.id === id) ?? null;
    if (!ev) return fail(404, 'not_found');
    const pdf = await renderEvidencePdf(ev, { generatedBy: admin.email });
    if (real) await auditReal(admin, 'billing.order.evidence_export', 'billing_order', id, {});
    else audit(admin, 'billing.order.evidence_export', `order:${id}`);
    return new Response(Buffer.from(pdf), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="order-evidence-${id.slice(0, 8)}.pdf"`,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  },
  { real: true },
);
