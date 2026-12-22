import 'server-only';
import { createServiceClient } from '@/lib/supabase/admin';
import type { Database } from '@/lib/supabase/types';
import type { Report, User } from '@/lib/types';
import { auditReal, toAdmin } from './gen/admin';
import { setStatus } from './admin-users';
import { appealHref } from '@/lib/support/appeal';

/**
 * Admin moderation on real data (/admin/moderation): user reports (public.reports), published work that matches a
 * banned word, and the banned-words list. Service role on the server only; the route has checked admin + 2FA.
 * Every decision is written to admin_audit_log (auditReal) and the owner gets an in-app notice with a link to ask
 * for a human review (Terms 14.4).
 *
 * Status in the database → status in the admin UI:
 *   open → pending · dismissed → dismissed (no breach, item stays) · approved → warned (owner warned, item stays)
 *   removed → removed (unpublished or deleted; also used after a ban)
 */
type GenRow = Database['public']['Tables']['generations']['Row'];
type ReportRow = Database['public']['Tables']['reports']['Row'];
type Actor = Pick<User, 'id'> & { impersonator?: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const UI_STATUS: Record<string, Report['status']> = { open: 'pending', dismissed: 'dismissed', approved: 'warned', removed: 'removed' };

async function people(ids: string[]) {
  const m = new Map<string, { displayName: string; username: string; status: string }>();
  const uniq = [...new Set(ids.filter(Boolean))];
  if (!uniq.length) return m;
  const { data } = await createServiceClient().from('profiles').select('user_id, display_name, username, status').in('user_id', uniq);
  for (const p of data ?? []) m.set(p.user_id, { displayName: p.display_name || p.username, username: p.username, status: p.status });
  return m;
}

async function bannedList(): Promise<string[]> {
  const { data, error } = await createServiceClient().from('banned_words').select('word').order('word');
  if (error) throw error;
  return (data ?? []).map((w) => w.word);
}

export async function moderationQueueReal() {
  const sb = createServiceClient();
  const { data: rows, error } = await sb.from('reports').select('*').order('created_at', { ascending: false }).limit(300);
  if (error) throw error;
  const reports = (rows ?? []) as ReportRow[];
  const genIds = [...new Set(reports.map((r) => r.generation_id).filter((x): x is string => !!x))];
  const { data: gens, error: gErr } = genIds.length ? await sb.from('generations').select('*').in('id', genIds) : { data: [], error: null };
  if (gErr) throw gErr;
  const adminGens = await toAdmin((gens ?? []) as GenRow[]);
  const genById = new Map(adminGens.map((g) => [g.id, g]));
  const who = await people(reports.flatMap((r) => [r.reporter_id ?? '', r.target_user_id ?? '']));

  const items = reports.map((r) => {
    const target = r.target_user_id ? who.get(r.target_user_id) : undefined;
    return {
      id: r.id,
      generationId: r.generation_id ?? '',
      targetUserId: r.target_user_id ?? undefined,
      reporterId: r.reporter_id ?? undefined,
      reason: r.reason as Report['reason'],
      note: r.details ?? undefined,
      status: UI_STATUS[r.status] ?? 'pending',
      createdAt: r.created_at,
      reporter: r.reporter_id ? who.get(r.reporter_id)?.displayName ?? null : null,
      generation: r.generation_id ? genById.get(r.generation_id) ?? null : null,
      authorStatus: target?.status ?? null,
      target: target && r.target_user_id ? { id: r.target_user_id, displayName: target.displayName, username: target.username } : null,
    };
  });
  const order = (s: string) => (s === 'pending' ? 0 : 1);
  items.sort((a, b) => order(a.status) - order(b.status) || b.createdAt.localeCompare(a.createdAt));

  // published work matching a banned word, not already reported
  const words = (await bannedList()).map((w) => w.toLowerCase()).filter(Boolean);
  let flagged: (Awaited<ReturnType<typeof toAdmin>>[number] & { matched: string })[] = [];
  if (words.length) {
    const reported = new Set(genIds);
    const { data: pub } = await sb.from('generations').select('*').eq('published', true).is('deleted_at', null).eq('status', 'succeeded')
      .order('created_at', { ascending: false }).limit(500);
    const hits = ((pub ?? []) as GenRow[])
      .filter((g) => !reported.has(g.id))
      .map((g) => ({ g, hit: words.find((w) => g.prompt.toLowerCase().includes(w)) }))
      .filter((x): x is { g: GenRow; hit: string } => !!x.hit)
      .slice(0, 50);
    const mapped = await toAdmin(hits.map((h) => h.g));
    flagged = mapped.map((g, i) => ({ ...g, matched: hits[i].hit }));
  }
  return { reports: items, flagged, bannedWords: await bannedList(), blocks: await autoBlocksReal(), real: true as const };
}

export type AutoBlock = { id: string; at: string; point: string; category: string; by: string; excerpt: string | null; ref: string | null; user: { id: string; displayName: string; username: string } | null };

/** The last 200 items the content filter refused (prompts, uploads, results), newest first. */
export async function autoBlocksReal(): Promise<AutoBlock[]> {
  const { data } = await createServiceClient().from('admin_audit_log').select('id, created_at, target_id, details')
    .eq('action', 'moderation.auto_block').order('created_at', { ascending: false }).limit(200);
  const rows = data ?? [];
  const who = await people(rows.map((r) => r.target_id ?? ''));
  return rows.map((r) => {
    const d = (r.details ?? {}) as { point?: string; category?: string; by?: string; excerpt?: string; ref?: string | null };
    const u = r.target_id ? who.get(r.target_id) : undefined;
    return {
      id: String(r.id), at: r.created_at, point: d.point ?? 'prompt', category: d.category ?? 'other', by: d.by ?? (d.category === 'banned_word' ? 'words' : 'ai'),
      excerpt: d.excerpt ?? null, ref: d.ref ?? null, user: u && r.target_id ? { id: r.target_id, displayName: u.displayName, username: u.username } : null,
    };
  });
}

export type ModAction = 'approve' | 'warn' | 'unpublish' | 'delete' | 'ban';
export type ModResult = { ok: true; reportId: string; status: Report['status'] } | { ok: false; status: number; code: string; message: string };
const bad = (status: number, code: string, message = code): ModResult => ({ ok: false, status, code, message });

/** Notice to the owner (always delivered; not a preference) with the human-review link. Best effort. */
async function notifyOwner(userId: string, kind: 'content_removed' | 'content_warning', genId: string | null, excerpt: string) {
  const { error } = await createServiceClient().from('notifications').insert({
    user_id: userId, kind, title: kind, body: excerpt.slice(0, 80), href: appealHref(kind === 'content_removed' ? 'removed' : 'warning', genId),
  });
  if (error) console.error('[moderation] notice not sent', error.message.slice(0, 160));
}

export async function moderateReal(admin: Actor, d: { action: ModAction; reportId?: string; generationId?: string; reason?: string }): Promise<ModResult> {
  const sb = createServiceClient();
  let report: ReportRow | null = null;
  if (d.reportId) {
    if (!UUID.test(d.reportId)) return bad(404, 'not_found');
    const { data } = await sb.from('reports').select('*').eq('id', d.reportId).maybeSingle();
    if (!data) return bad(404, 'not_found');
    report = data as ReportRow;
  }
  const genId = report?.generation_id ?? (d.generationId && UUID.test(d.generationId) ? d.generationId : null);
  let gen: GenRow | null = null;
  if (genId) {
    const { data } = await sb.from('generations').select('*').eq('id', genId).maybeSingle();
    gen = (data as GenRow | null) ?? null;
  }
  if (!report && !gen) return bad(404, 'not_found');
  const ownerId = gen?.user_id ?? report?.target_user_id ?? null;
  if ((d.action === 'unpublish' || d.action === 'delete') && !gen) return bad(400, 'no_item', 'This report is about a profile, not an item');
  if ((d.action === 'warn' || d.action === 'ban') && !ownerId) return bad(404, 'not_found');
  if (d.action === 'ban' && ownerId === (admin.impersonator ?? admin.id)) return bad(400, 'cannot_ban_self');
  if (d.action === 'ban' && !d.reason?.trim()) return bad(400, 'reason_required', 'A written reason is required');

  // an auto-flagged item without a report gets one, so the decision is on record and it leaves the queue
  if (!report && gen) {
    const { data, error } = await sb.from('reports').insert({ reporter_id: null, generation_id: gen.id, target_user_id: gen.user_id, reason: 'auto_flag', details: 'Banned-word match', status: 'open' }).select('*').single();
    if (error || !data) throw new Error(`report insert failed: ${error?.message}`);
    report = data as ReportRow;
  }
  const r = report!;
  const now = new Date().toISOString();
  let dbStatus: 'dismissed' | 'approved' | 'removed';
  switch (d.action) {
    case 'approve':
      dbStatus = 'dismissed';
      break;
    case 'warn':
      dbStatus = 'approved';
      break;
    case 'unpublish': {
      const { error } = await sb.from('generations').update({ published: false }).eq('id', gen!.id);
      if (error) throw error;
      dbStatus = 'removed';
      break;
    }
    case 'delete': {
      // same soft delete as the owner's own Delete: hidden everywhere, files to Trash (purged after 30 days)
      const { error } = await sb.from('generations').update({ published: false, deleted_at: now }).eq('id', gen!.id);
      if (error) throw error;
      await sb.from('assets').update({ trashed_at: now }).eq('generation_id', gen!.id).eq('user_id', gen!.user_id);
      dbStatus = 'removed';
      break;
    }
    case 'ban': {
      // admin_set_status checks the actor, refuses admins/self, requires the reason and writes its own audit row
      const code = await setStatus(admin, ownerId!, 'banned', d.reason);
      if (code !== 'ok' && code !== 'unchanged') return bad(code === 'not_found' ? 404 : 400, code);
      await sb.from('generations').update({ published: false }).eq('user_id', ownerId!).eq('published', true);
      dbStatus = 'removed';
      break;
    }
  }

  // close this report and every other open report on the same item (or the same profile)
  let upd = sb.from('reports').update({ status: dbStatus, resolved_by: admin.impersonator ?? admin.id }).eq('status', 'open');
  upd = r.generation_id ? upd.eq('generation_id', r.generation_id) : upd.eq('id', r.id);
  const { error: rErr } = await upd;
  if (rErr) throw rErr;
  if (r.status !== 'open') await sb.from('reports').update({ status: dbStatus, resolved_by: admin.impersonator ?? admin.id }).eq('id', r.id);

  if (ownerId && d.action !== 'approve' && d.action !== 'ban') {
    await notifyOwner(ownerId, d.action === 'warn' ? 'content_warning' : 'content_removed', gen?.id ?? null, gen?.prompt ?? '');
  }
  await auditReal(admin, `moderation.${d.action}`, gen ? 'generation' : 'user', gen?.id ?? ownerId ?? r.id,
    { report: r.id, reason: r.reason, owner: ownerId, status: dbStatus }, d.reason);
  return { ok: true, reportId: r.id, status: UI_STATUS[dbStatus] };
}

/** Replace the banned-words list (prompts containing one are blocked before generation; agents.ts caches it 60 s). */
export async function setBannedWordsReal(admin: Actor, words: string[]) {
  const sb = createServiceClient();
  const next = [...new Set(words.map((w) => w.trim().toLowerCase()).filter(Boolean))];
  const current = await bannedList();
  const added = next.filter((w) => !current.includes(w));
  const removed = current.filter((w) => !next.includes(w));
  if (removed.length) { const { error } = await sb.from('banned_words').delete().in('word', removed); if (error) throw error; }
  if (added.length) { const { error } = await sb.from('banned_words').upsert(added.map((word) => ({ word }))); if (error) throw error; }
  (globalThis as { __vinomBanned?: unknown }).__vinomBanned = undefined;
  if (added.length || removed.length) await auditReal(admin, 'moderation.words', 'banned_words', 'banned-words', { added, removed });
  return bannedList();
}
