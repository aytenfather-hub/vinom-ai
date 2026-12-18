import { z } from 'zod';
import { fail, ok, latency, readJson, withAdmin } from '@/lib/server/http';
import { getDb } from '@/lib/server/db';
import { CreditError, grant } from '@/lib/server/credits';
import { audit } from '@/lib/server/admin';

type Ctx = { params: Promise<{ id: string }> };

// NOTE: this is an admin-only balance adjustment; the amount is the admin's explicit decision (not a client-side price).
const body = z.object({
  delta: z.number().int().min(-100000).max(100000).refine((n) => n !== 0, 'Amount must not be zero'),
  reason: z.string().trim().min(3, 'A written reason is required').max(300),
});

/** POST /api/admin/users/:id/credits { delta, reason } → ledger 'admin_adjust' + audit. */
export const POST = withAdmin<Ctx>(async (admin, req, { params }) => {
  await latency();
  const { id } = await params;
  if (!getDb().users.get(id)) return fail(404, 'not_found');
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_body', parsed.error.issues[0]?.message);
  const { delta, reason } = parsed.data;
  try {
    const entry = grant(id, delta, 'admin_adjust', `Admin adjustment · ${reason}`, admin.impersonator ?? admin.id);
    audit(admin, 'credits.adjust', id, `${delta > 0 ? '+' : ''}${delta} · ${reason}`);
    return ok({ entry, balance: entry.balanceAfter });
  } catch (e) {
    if (e instanceof CreditError) return fail(400, e.code, e.message);
    throw e;
  }
});
