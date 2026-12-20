import 'server-only';
import { createServiceClient } from '@/lib/supabase/admin';
import type { Json } from '@/lib/supabase/types';
import { auditReal } from '@/lib/server/gen/admin';

/**
 * Support inbox on the database (public.support_tickets). Written only from the server with the service role:
 * the contact form, the contact-sales form and the support assistant's "talk to a person" all land here, and
 * admins answer from /admin/support. A signed-in user can read their own tickets (RLS), nobody else can.
 * `body` is the first message; later messages (staff replies, the user's follow-ups) are in `messages`.
 */
type Msg = { from: 'user' | 'staff'; author: string; body: string; at: string };
type Row = {
  id: string; user_id: string | null; email: string; category: string; subject: string; body: string;
  status: string; priority: string; assignee_id: string | null; messages: Json; created_at: string;
};
type Actor = { id: string; impersonator?: string };
const TICKET_COLS = 'id, user_id, email, category, subject, body, status, priority, assignee_id, messages, created_at';

export type TicketInput = {
  userId: string | null; name: string; email: string; category: string; subject: string; body: string; priority: 'low' | 'normal' | 'high';
};

export async function createRealTicket(t: TicketInput): Promise<string> {
  const { data, error } = await createServiceClient().from('support_tickets').insert({
    user_id: t.userId, email: t.email.trim().toLowerCase(), category: t.category, subject: t.subject.slice(0, 160),
    body: t.body.slice(0, 5000), priority: t.priority, status: 'open',
    messages: [{ from: 'user', author: t.name.slice(0, 80), body: '', at: new Date().toISOString(), first: true }] as unknown as NonNullable<Json>,
  }).select('id').single();
  if (error || !data) throw new Error(`ticket insert failed: ${error?.message}`);
  return data.id;
}

async function staff() {
  const { data } = await createServiceClient().from('profiles').select('user_id, display_name').eq('role', 'admin');
  return (data ?? []).map((p) => ({ id: p.user_id, name: p.display_name || 'Admin' }));
}

async function names(ids: string[]) {
  const m = new Map<string, { displayName: string; username: string; avatarSeed: string }>();
  if (!ids.length) return m;
  const { data } = await createServiceClient().from('profiles').select('user_id, display_name, username').in('user_id', ids);
  for (const p of data ?? []) m.set(p.user_id, { displayName: p.display_name || p.username, username: p.username, avatarSeed: p.user_id });
  return m;
}

function messagesOf(r: Row): Msg[] {
  const raw = Array.isArray(r.messages) ? (r.messages as { from?: string; author?: string; body?: string; at?: string; first?: boolean }[]) : [];
  const firstAuthor = raw.find((m) => m.first)?.author ?? r.email;
  const rest = raw.filter((m) => !m.first && typeof m.body === 'string' && m.body).map((m) => ({
    from: m.from === 'staff' ? 'staff' as const : 'user' as const, author: m.author ?? '', body: m.body!, at: m.at ?? r.created_at,
  }));
  return [{ from: 'user', author: firstAuthor, body: r.body, at: r.created_at }, ...rest];
}

function toRow(r: Row, who: Map<string, { displayName: string; username: string; avatarSeed: string }>, team: { id: string; name: string }[]) {
  const messages = messagesOf(r);
  const prio = r.priority === 'urgent' ? 'high' : (r.priority as 'low' | 'normal' | 'high');
  return {
    id: r.id, userId: r.user_id ?? 'guest', subject: r.subject, status: r.status as 'open' | 'pending' | 'closed', priority: prio,
    category: r.category, createdAt: r.created_at, messages, email: r.email,
    customer: r.user_id ? who.get(r.user_id) ?? { displayName: messages[0].author, username: '', avatarSeed: r.user_id } : { displayName: messages[0].author, username: '', avatarSeed: r.email },
    assignee: r.assignee_id, assigneeName: r.assignee_id ? team.find((s) => s.id === r.assignee_id)?.name ?? null : null,
    lastAt: messages.at(-1)?.at ?? r.created_at,
  };
}

export async function adminListTickets(sp: URLSearchParams) {
  const sb = createServiceClient();
  const { data } = await sb.from('support_tickets').select(TICKET_COLS).order('created_at', { ascending: false }).limit(300);
  const rows = (data ?? []) as Row[];
  const [who, team] = await Promise.all([names([...new Set(rows.flatMap((r) => (r.user_id ? [r.user_id] : [])))]), staff()]);
  let items = rows.map((r) => toRow(r, who, team));
  const counts = { open: 0, pending: 0, closed: 0 };
  for (const t of items) counts[t.status]++;
  const status = sp.get('status');
  const priority = sp.get('priority');
  const q = (sp.get('q') ?? '').trim().toLowerCase();
  if (status) items = items.filter((t) => t.status === status);
  if (priority) items = items.filter((t) => t.priority === priority);
  if (q) items = items.filter((t) => t.subject.toLowerCase().includes(q) || t.email.includes(q) || t.customer.displayName.toLowerCase().includes(q));
  const order = { high: 0, normal: 1, low: 2 } as const;
  items.sort((a, b) => Number(a.status === 'closed') - Number(b.status === 'closed') || order[a.priority] - order[b.priority] || b.lastAt.localeCompare(a.lastAt));
  return { items, counts, staff: team };
}

async function rowById(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data } = await createServiceClient().from('support_tickets').select(TICKET_COLS).eq('id', id).maybeSingle();
  return (data as Row | null) ?? null;
}

export async function adminGetTicket(id: string) {
  const r = await rowById(id);
  if (!r) return null;
  const [who, team] = await Promise.all([names(r.user_id ? [r.user_id] : []), staff()]);
  return { ticket: toRow(r, who, team), staff: team };
}

export async function adminPatchTicket(actor: Actor, id: string, d: { status?: string; priority?: string; assignee?: string | null }, hasAssignee: boolean) {
  const r = await rowById(id);
  if (!r) return { ok: false as const, status: 404, code: 'not_found' };
  const team = await staff();
  const patch: { status?: string; priority?: string; assignee_id?: string | null } = {};
  const changes: string[] = [];
  if (d.status && d.status !== r.status) { patch.status = d.status; changes.push(`status ${r.status} → ${d.status}`); }
  if (d.priority && d.priority !== r.priority) { patch.priority = d.priority; changes.push(`priority ${r.priority} → ${d.priority}`); }
  if (hasAssignee) {
    const next = d.assignee ?? null;
    if (next && !team.some((s) => s.id === next)) return { ok: false as const, status: 400, code: 'invalid_assignee' };
    if (next !== r.assignee_id) { patch.assignee_id = next; changes.push(`assignee → ${next ?? 'none'}`); }
  }
  if (changes.length) {
    await createServiceClient().from('support_tickets').update(patch).eq('id', id);
    await auditReal(actor, 'ticket.update', 'support_ticket', id, { changes });
  }
  return { ok: true as const, ...(await adminGetTicket(id))! };
}

/** Staff reply. No email goes out from here yet: the reply is stored and shown in the inbox. */
export async function adminReplyTicket(actor: Actor, id: string, body: string, close: boolean) {
  const r = await rowById(id);
  if (!r) return { ok: false as const, status: 404, code: 'not_found' };
  const team = await staff();
  const author = team.find((s) => s.id === (actor.impersonator ?? actor.id))?.name ?? 'VINOM';
  const msgs = Array.isArray(r.messages) ? [...(r.messages as unknown[])] : [];
  msgs.push({ from: 'staff', author, body, at: new Date().toISOString() });
  await createServiceClient().from('support_tickets').update({
    messages: msgs as NonNullable<Json>, status: close ? 'closed' : 'pending', assignee_id: r.assignee_id ?? actor.impersonator ?? actor.id,
  }).eq('id', id);
  await auditReal(actor, 'ticket.reply', 'support_ticket', id, { body: body.slice(0, 80), close });
  return { ok: true as const, ...(await adminGetTicket(id))! };
}
