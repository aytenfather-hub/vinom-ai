import { z } from 'zod';
import { fail, ok, latency, readJson, withAdmin } from '@/lib/server/http';
import { getDb, nowIso } from '@/lib/server/db';
import { audit, extra, profileName, staffList, ticketRow } from '@/lib/server/admin';
import { isRealData } from '@/lib/env';
import { adminGetTicket, adminPatchTicket, adminReplyTicket } from '@/lib/server/support-real';

type Ctx = { params: Promise<{ id: string }> };

export const GET = withAdmin<Ctx>(async (_admin, _req, { params }) => {
  const { id } = await params;
  if (isRealData()) {
    const r = await adminGetTicket(id);
    return r ? ok(r) : fail(404, 'not_found');
  }
  if (!getDb().tickets.has(id)) return fail(404, 'not_found');
  return ok({ ticket: ticketRow(id), staff: staffList() });
}, { real: true });

const patchBody = z.object({
  status: z.enum(['open', 'pending', 'closed']).optional(),
  priority: z.enum(['low', 'normal', 'high']).optional(),
  assignee: z.string().max(64).nullable().optional(),
});

/** PATCH /api/admin/tickets/:id { status?, priority?, assignee? } */
export const PATCH = withAdmin<Ctx>(async (admin, req, { params }) => {
  const { id } = await params;
  const raw = await readJson<Record<string, unknown>>(req);
  const parsed = patchBody.safeParse(raw);
  if (!parsed.success) return fail(400, 'invalid_body');
  const d = parsed.data;
  if (isRealData()) {
    const r = await adminPatchTicket(admin, id, d, 'assignee' in raw);
    return r.ok ? ok({ ticket: r.ticket }) : fail(r.status, r.code);
  }
  await latency();
  const t = getDb().tickets.get(id);
  if (!t) return fail(404, 'not_found');
  const changes: string[] = [];
  if (d.status && d.status !== t.status) { changes.push(`status ${t.status} → ${d.status}`); t.status = d.status; }
  if (d.priority && d.priority !== t.priority) { changes.push(`priority ${t.priority} → ${d.priority}`); t.priority = d.priority; }
  if ('assignee' in raw) {
    const map = extra().ticketAssignee;
    const next = d.assignee ?? null;
    if (next && !staffList().some((s) => s.id === next)) return fail(400, 'invalid_assignee');
    if ((map.get(id) ?? null) !== next) {
      if (next) map.set(id, next); else map.delete(id);
      changes.push(`assignee → ${next ?? 'none'}`);
    }
  }
  if (changes.length) audit(admin, 'ticket.update', id, changes.join(' · '));
  return ok({ ticket: ticketRow(id) });
}, { real: true });

const replyBody = z.object({ body: z.string().trim().min(1).max(4000), close: z.boolean().default(false) });

/** POST /api/admin/tickets/:id { body, close? } — staff reply (mock: no email is sent). */
export const POST = withAdmin<Ctx>(async (admin, req, { params }) => {
  const { id } = await params;
  const parsed = replyBody.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_body');
  if (isRealData()) {
    const r = await adminReplyTicket(admin, id, parsed.data.body, parsed.data.close);
    return r.ok ? ok({ ticket: r.ticket }) : fail(r.status, r.code);
  }
  await latency();
  const t = getDb().tickets.get(id);
  if (!t) return fail(404, 'not_found');
  const author = profileName(admin.impersonator ?? admin.id).displayName;
  t.messages.push({ from: 'staff', author, body: parsed.data.body, at: nowIso() });
  t.status = parsed.data.close ? 'closed' : 'pending';
  if (!extra().ticketAssignee.has(id)) extra().ticketAssignee.set(id, admin.id);
  audit(admin, 'ticket.reply', id, `${parsed.data.body.slice(0, 80)}${parsed.data.close ? ' · closed' : ''}`);
  return ok({ ticket: ticketRow(id) });
}, { real: true });
