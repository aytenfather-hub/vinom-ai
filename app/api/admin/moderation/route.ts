import { z } from 'zod';
import { fail, ok, latency, readJson, withAdmin } from '@/lib/server/http';
import { getDb, newId, nowIso } from '@/lib/server/db';
import { adminGeneration, audit, profileName } from '@/lib/server/admin';
import type { Report } from '@/lib/types';
import { isRealData } from '@/lib/env';
import { moderateReal, moderationQueueReal, setBannedWordsReal } from '@/lib/server/moderation-real';

/** GET /api/admin/moderation — report queue, auto-flagged published items (banned words), banned words list. */
export const GET = withAdmin(async () => {
  if (isRealData()) return ok(await moderationQueueReal());
  await latency();
  const db = getDb();
  const reported = new Set([...db.reports.values()].map((r) => r.generationId));
  const order: Record<Report['status'], number> = { pending: 0, approved: 1, removed: 1, banned: 1, dismissed: 1, warned: 1 };
  const reports = [...db.reports.values()]
    .map((r) => {
      const gen = db.generations.get(r.generationId);
      const targetId = gen?.userId ?? r.targetUserId;
      const target = targetId ? { id: targetId, ...profileName(targetId) } : null;
      return { ...r, reporter: r.reporterId ? profileName(r.reporterId).displayName : null, generation: gen ? adminGeneration(gen) : null, authorStatus: targetId ? db.users.get(targetId)?.status ?? null : null, target };
    })
    .sort((a, b) => order[a.status] - order[b.status] || b.createdAt.localeCompare(a.createdAt));
  const words = db.bannedWords.map((w) => w.toLowerCase()).filter(Boolean);
  const flagged = [...db.generations.values()]
    .filter((g) => g.published && !g.deletedAt && !reported.has(g.id))
    .map((g) => ({ g, hit: words.find((w) => g.prompt.toLowerCase().includes(w)) }))
    .filter((x) => x.hit)
    .map(({ g, hit }) => ({ ...adminGeneration(g), matched: hit! }));
  const { localRuleHit } = await import('@/lib/server/gen/local-rules');
  // demo: what the filter would have refused among the sample prompts
  const blocks = [...db.generations.values()]
    .map((g) => ({ g, hit: localRuleHit(g.prompt) }))
    .filter((x) => x.hit)
    .slice(0, 50)
    .map(({ g, hit }) => ({ id: g.id, at: g.createdAt, point: 'prompt', category: hit!.category, by: 'local', excerpt: g.prompt.slice(0, 200), ref: g.id, user: { id: g.userId, ...profileName(g.userId) } }));
  return ok({ reports, flagged, bannedWords: db.bannedWords, blocks, real: false });
}, { real: true });

const actionBody = z.object({
  action: z.enum(['approve', 'warn', 'unpublish', 'delete', 'ban']),
  reportId: z.string().max(64).optional(),
  generationId: z.string().max(80).optional(),
  reason: z.string().trim().max(300).optional(),
});

/** POST /api/admin/moderation { action, reportId? | generationId?, reason? } — approve (dismiss) / warn / unpublish / delete / ban. */
export const POST = withAdmin(async (admin, req) => {
  const parsed = actionBody.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_body');
  if (isRealData()) {
    const r = await moderateReal(admin, parsed.data);
    return r.ok ? ok({ report: { id: r.reportId, status: r.status } }) : fail(r.status, r.code, r.message);
  }
  await latency();
  const { action, reason } = parsed.data;
  const db = getDb();
  let report: Report | undefined = parsed.data.reportId ? db.reports.get(parsed.data.reportId) : undefined;
  const genId = report?.generationId || parsed.data.generationId;
  const gen = genId ? db.generations.get(genId) : undefined;
  if (report && !gen) {
    // a report on a profile (no item): dismiss, warn or ban the account
    if (action === 'unpublish' || action === 'delete') return fail(400, 'no_item', 'This report is about a profile, not an item');
    const target = report.targetUserId ? db.users.get(report.targetUserId) : undefined;
    if (action === 'ban') {
      if (!target) return fail(404, 'not_found');
      if (target.id === admin.id) return fail(400, 'cannot_ban_self');
      if (target.role === 'admin') return fail(403, 'cannot_ban_admin');
      target.status = 'banned';
      for (const g of db.generations.values()) if (g.userId === target.id) g.published = false;
    }
    report.status = action === 'approve' ? 'dismissed' : action === 'warn' ? 'warned' : 'banned';
    audit(admin, `moderation.${action}`, report.targetUserId ?? report.id, [report.id, report.reason, reason].filter(Boolean).join(' · '));
    return ok({ report });
  }
  if (!gen) return fail(404, 'not_found');
  if (!report) {
    // auto-flagged item without a report yet: record the decision so it leaves the queue
    report = { id: newId('rpt'), generationId: gen.id, reason: 'auto_flag', note: 'Banned-word match', status: 'pending', createdAt: nowIso() };
    db.reports.set(report.id, report);
  }
  if (action === 'ban' && gen.userId === admin.id) return fail(400, 'cannot_ban_self');
  const author = db.users.get(gen.userId);
  if (action === 'ban' && author?.role === 'admin') return fail(403, 'cannot_ban_admin');
  switch (action) {
    case 'approve':
      report.status = 'approved';
      break;
    case 'warn':
      report.status = 'warned';
      break;
    case 'unpublish':
      gen.published = false;
      report.status = 'removed';
      break;
    case 'delete':
      gen.published = false;
      gen.deletedAt = nowIso();
      report.status = 'removed';
      break;
    case 'ban':
      gen.published = false;
      report.status = 'banned';
      if (author) {
        author.status = 'banned';
        for (const g of db.generations.values()) if (g.userId === author.id) g.published = false;
      }
      break;
  }
  audit(admin, `moderation.${action}`, action === 'ban' ? gen.userId : gen.id, [report.id, report.reason, reason].filter(Boolean).join(' · '));
  return ok({ report });
}, { real: true });

const wordsBody = z.object({ words: z.array(z.string().trim().min(1).max(60)).max(500) });

/** PUT /api/admin/moderation { words } — replace the banned words list (createGeneration blocks prompts containing them). */
export const PUT = withAdmin(async (admin, req) => {
  const parsed = wordsBody.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_body');
  if (isRealData()) return ok({ bannedWords: await setBannedWordsReal(admin, parsed.data.words) });
  await latency();
  const db = getDb();
  const next = [...new Set(parsed.data.words.map((w) => w.toLowerCase()))];
  const added = next.filter((w) => !db.bannedWords.includes(w));
  const removed = db.bannedWords.filter((w) => !next.includes(w));
  db.bannedWords = next;
  if (added.length || removed.length) audit(admin, 'moderation.words', 'banned-words', [added.length ? `+ ${added.join(', ')}` : '', removed.length ? `− ${removed.join(', ')}` : ''].filter(Boolean).join(' · '));
  return ok({ bannedWords: db.bannedWords });
}, { real: true });
