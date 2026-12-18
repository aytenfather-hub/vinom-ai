import { z } from 'zod';
import { fail, ok, latency, readJson, withAdmin } from '@/lib/server/http';
import { getDb, nowIso } from '@/lib/server/db';
import { CreditError, grant } from '@/lib/server/credits';
import { audit, extra } from '@/lib/server/admin';

type Ctx = { params: Promise<{ id: string }> };

const body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('refund'), reason: z.string().trim().min(3, 'A written reason is required').max(300) }),
  z.object({ action: z.literal('dispute'), status: z.enum(['needs_response', 'under_review', 'won', 'lost']), note: z.string().trim().max(300).optional() }),
]);

/**
 * POST /api/admin/payments/:invoiceId
 *  { action: 'refund', reason }  — mock refund (no PSP call). Credit top-ups also reverse the purchased credits in the ledger.
 *  { action: 'dispute', status } — move a dispute through needs_response → under_review → won / lost.
 */
export const POST = withAdmin<Ctx>(async (admin, req, { params }) => {
  await latency();
  const { id } = await params;
  const db = getDb();
  const inv = db.invoices.find((i) => i.id === id);
  if (!inv) return fail(404, 'not_found');
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_body', parsed.error.issues[0]?.message);

  if (parsed.data.action === 'refund') {
    if (inv.status === 'refunded') return fail(409, 'already_refunded', 'Already refunded');
    if (inv.status === 'open') return fail(409, 'not_paid', 'Invoice is not paid');
    inv.status = 'refunded';
    let reversed = 0;
    const m = /([\d,]+)\s*credits/i.exec(inv.description);
    if (m) {
      const credits = Number(m[1].replace(/,/g, ''));
      const bal = db.wallets.get(inv.userId)?.balance ?? 0;
      reversed = Math.min(credits, bal);
      try {
        if (reversed > 0) grant(inv.userId, -reversed, 'admin_adjust', `Refund ${inv.number} · purchased credits reversed`, inv.id);
      } catch (e) {
        if (!(e instanceof CreditError)) throw e;
        reversed = 0;
      }
    }
    const d = extra().disputes.get(inv.id);
    if (d) { d.status = 'lost'; d.updatedAt = nowIso(); }
    audit(admin, 'payment.refund', inv.number, [`$${inv.amountUsd}`, reversed ? `✦ −${reversed}` : '', parsed.data.reason].filter(Boolean).join(' · '));
    return ok({ invoice: inv, reversedCredits: reversed });
  }

  const disputes = extra().disputes;
  let d = disputes.get(inv.id);
  if (!d) {
    d = { invoiceId: inv.id, status: 'needs_response', reason: parsed.data.note || 'Opened by admin', openedAt: nowIso(), updatedAt: nowIso() };
    disputes.set(inv.id, d);
  }
  const from = d.status;
  d.status = parsed.data.status;
  d.updatedAt = nowIso();
  inv.status = d.status === 'won' ? 'paid' : d.status === 'lost' ? 'refunded' : 'disputed';
  audit(admin, 'payment.dispute', inv.number, [`${from} → ${d.status}`, parsed.data.note].filter(Boolean).join(' · '));
  return ok({ invoice: inv, dispute: d });
});
