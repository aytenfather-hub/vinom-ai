import { ok, latency, withAdmin } from '@/lib/server/http';
import { getDb } from '@/lib/server/db';
import { staffList, ticketRow } from '@/lib/server/admin';
import { isRealData } from '@/lib/env';
import { adminListTickets } from '@/lib/server/support-real';

/** GET /api/admin/tickets?status=&priority=&q= — support inbox. */
export const GET = withAdmin(async (_admin, req) => {
  const sp = new URL(req.url).searchParams;
  if (isRealData()) return ok(await adminListTickets(sp));
  await latency();
  const status = sp.get('status');
  const priority = sp.get('priority');
  const q = (sp.get('q') ?? '').trim().toLowerCase();
  let items = [...getDb().tickets.keys()].map(ticketRow);
  const counts = { open: 0, pending: 0, closed: 0 };
  for (const t of items) counts[t.status]++;
  if (status) items = items.filter((t) => t.status === status);
  if (priority) items = items.filter((t) => t.priority === priority);
  if (q) items = items.filter((t) => t.subject.toLowerCase().includes(q) || t.email.toLowerCase().includes(q) || t.customer.displayName.toLowerCase().includes(q));
  const prio = { high: 0, normal: 1, low: 2 } as const;
  items.sort((a, b) => Number(a.status === 'closed') - Number(b.status === 'closed') || prio[a.priority] - prio[b.priority] || b.lastAt.localeCompare(a.lastAt));
  return ok({ items, counts, staff: staffList() });
}, { real: true });
