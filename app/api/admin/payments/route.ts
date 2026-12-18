import { ok, latency, withAdmin } from '@/lib/server/http';
import { getDb } from '@/lib/server/db';
import { extra, profileName } from '@/lib/server/admin';

/** GET /api/admin/payments?status=&q= — all invoices/payments + disputes. */
export const GET = withAdmin(async (_admin, req) => {
  await latency();
  const sp = new URL(req.url).searchParams;
  const status = sp.get('status');
  const q = (sp.get('q') ?? '').trim().toLowerCase();
  const db = getDb();
  let invoices = [...db.invoices]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((i) => ({ ...i, customer: profileName(i.userId), email: db.users.get(i.userId)?.email ?? '' }));
  if (status) invoices = invoices.filter((i) => i.status === status);
  if (q) invoices = invoices.filter((i) => i.number.toLowerCase().includes(q) || i.email.toLowerCase().includes(q) || i.customer.displayName.toLowerCase().includes(q));
  const disputes = [...extra().disputes.values()].map((d) => {
    const inv = db.invoices.find((i) => i.id === d.invoiceId);
    return { ...d, invoice: inv ? { ...inv, customer: profileName(inv.userId) } : null };
  });
  const sum = (s: string) => db.invoices.filter((i) => i.status === s).reduce((acc, i) => acc + i.amountUsd, 0);
  return ok({ invoices, disputes, totals: { paid: sum('paid'), refunded: sum('refunded'), disputed: sum('disputed') } });
});
