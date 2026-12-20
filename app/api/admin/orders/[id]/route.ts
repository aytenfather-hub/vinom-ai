import { fail, ok, withAdmin } from '@/lib/server/http';
import { isRealData } from '@/lib/env';
import { audit } from '@/lib/server/admin';
import { auditReal } from '@/lib/server/gen/admin';
import { loadOrderEvidence } from '@/lib/server/billing/evidence';
import { DEMO_EVIDENCE } from '@/lib/server/billing/evidence-demo';

/** GET /api/admin/orders/:id — all dispute evidence of one order. Reading it is audited (it holds IPs and user agents). */
export const GET = withAdmin<{ params: Promise<{ id: string }> }>(
  async (admin, _req, ctx) => {
    const { id } = await ctx.params;
    if (!/^[0-9a-f-]{36}$/.test(id)) return fail(404, 'not_found');
    if (!isRealData()) {
      const ev = DEMO_EVIDENCE.find((e) => e.order.id === id);
      if (!ev) return fail(404, 'not_found');
      audit(admin, 'billing.order.evidence_view', `order:${id}`);
      return ok({ evidence: ev });
    }
    const ev = await loadOrderEvidence(id);
    if (!ev) return fail(404, 'not_found');
    await auditReal(admin, 'billing.order.evidence_view', 'billing_order', id, {});
    return ok({ evidence: ev });
  },
  { real: true },
);
