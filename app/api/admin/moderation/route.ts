import { z } from 'zod';
import { fail, ok, latency, readJson, withAdmin } from '@/lib/server/http';
import { getDb, newId, nowIso } from '@/lib/server/db';
import { adminGeneration, audit, profileName } from '@/lib/server/admin';
import type { Report } from '@/lib/types';

/** GET /api/admin/moderation — report queue, auto-flagged published items (banned words), banned words list. */
export const GET = withAdmin(async () => {
  await latency();
  const db = getDb();
  const reported = new Set([...db.reports.values()].map((r) => r.generationId));
  const order = { pending: 0, approved: 1, removed: 1, banned: 1 } as const;
  const reports = [...db.reports.values()]
    .map((r) => {
      const gen = db.generations.get(r.generationId);
      return { ...r, reporter: r.reporterId ? profileName(r.reporterId).displayName : null, generation: gen ? adminGeneration(gen) : null, authorStatus: gen ? db.users.get(gen.userId)?.status ?? null : null };
    })
    .sort((a, b) => order[a.status] - order[b.status] || b.createdAt.localeCompare(a.createdAt));
  const words = db.bannedWords.map((w) => w.toLowerCase()).filter(Boolean);
  const flagged = [...db.generations.values()]
    .filter((g) => g.published && !g.deletedAt && !reported.has(g.id))
    .map((g) => ({ g, hit: words.find((w) => g.prompt.toLowerCase().includes(w)) }))
    .filter((x) => x.hit)
    .map(({ g, hit }) => ({ ...adminGeneration(g), matched: hit! }));
  return ok({ reports, flagged, bannedWords: db.bannedWords });
});

const actionBody = z.object({
  action: z.enum(['approve', 'unpublish', 'delete', 'ban']),
  reportId: z.string().max(64).optional(),
  generationId: z.string().max(80).optional(),
  reason: z.string().trim().max(300).optional(),
});

/** POST /api/admin/moderation { action, reportId? | generationId?, reason? } */
export const POST = withAdmin(async (admin, req) => {
  await latency();
  const parsed = actionBody.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_body');
  const { action, reason } = parsed.data;
  const db = getDb();
  let report: Report | undefined = parsed.data.reportId ? db.reports.get(parsed.data.reportId) : undefined;
  const genId = report?.generationId ?? parsed.data.generationId;
  const gen = genId ? db.generations.get(genId) : undefined;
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
});

const wordsBody = z.object({ words: z.array(z.string().trim().min(1).max(60)).max(500) });

/** PUT /api/admin/moderation { words } — replace the banned words list (createGeneration blocks prompts containing them). */
export const PUT = withAdmin(async (admin, req) => {
  await latency();
  const parsed = wordsBody.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_body');
  const db = getDb();
  const next = [...new Set(parsed.data.words.map((w) => w.toLowerCase()))];
  const added = next.filter((w) => !db.bannedWords.includes(w));
  const removed = db.bannedWords.filter((w) => !next.includes(w));
  db.bannedWords = next;
  if (added.length || removed.length) audit(admin, 'moderation.words', 'banned-words', [added.length ? `+ ${added.join(', ')}` : '', removed.length ? `− ${removed.join(', ')}` : ''].filter(Boolean).join(' · '));
  return ok({ bannedWords: db.bannedWords });
});
