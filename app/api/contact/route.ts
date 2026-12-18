import { isRealData } from '@/lib/env';
import { z } from 'zod';
import { fail, latency, ok, readJson, comingSoon } from '@/lib/server/http';
import { getSessionUser } from '@/lib/server/session';
import { getDb, newId, nowIso } from '@/lib/server/db';

const body = z.object({
  source: z.enum(['contact', 'enterprise']),
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(200),
  company: z.string().trim().max(120).optional(),
  topic: z.enum(['general', 'support', 'billing', 'press', 'partnership', 'sales']).default('general'),
  teamSize: z.enum(['1-10', '11-50', '51-200', '201-1000', '1000+']).optional(),
  volume: z.enum(['lt10k', '10k-100k', '100k-1m', 'gt1m']).optional(),
  message: z.string().trim().min(10).max(4000),
});

/** Public contact / contact-sales form → stored as a SupportTicket (visible in /admin/support). */
export async function POST(req: Request) {
  if (isRealData()) return comingSoon(); // support tickets move to the database in step 2.8 — never accept and drop a message
  await latency(400, 900);
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_contact', parsed.error.issues[0]?.message ?? 'Invalid');
  const d = parsed.data;
  const user = await getSessionUser();
  const db = getDb();
  const id = newId('tkt');
  const isSales = d.source === 'enterprise' || d.topic === 'sales';
  const header = [
    `From: ${d.name} <${d.email}>`,
    d.company ? `Company: ${d.company}` : null,
    d.teamSize ? `Team size: ${d.teamSize}` : null,
    d.volume ? `Monthly volume: ${d.volume}` : null,
    `Topic: ${d.topic} · via /${d.source}`,
  ].filter(Boolean).join('\n');
  db.tickets.set(id, {
    id,
    userId: user?.id ?? 'guest',
    subject: isSales ? `[Sales] ${d.company || d.name}` : `[${d.topic}] ${d.message.slice(0, 60)}`,
    status: 'open',
    priority: isSales ? 'high' : d.topic === 'billing' || d.topic === 'support' ? 'normal' : 'low',
    createdAt: nowIso(),
    messages: [{ from: 'user', author: d.name, body: `${header}\n\n${d.message}`, at: nowIso() }],
  });
  return ok({ ok: true, ticketId: id });
}
