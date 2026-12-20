import { fail, latency, ok, readJson, withUser } from '@/lib/server/http';
import { isRealData } from '@/lib/env';
import { rateLimit } from '@/lib/server/rate-limit';
import { createReportReal, reportBody } from '@/lib/server/reports';
import { getDb, newId, nowIso } from '@/lib/server/db';

/**
 * POST /api/reports { generationId | username, reason, details? } — report a public item or profile (Terms 12.3).
 * Answers { ok: true } also when the same open report already exists (no second row). Signed-out visitors use the
 * abuse email shown in the dialog instead.
 */
export const POST = withUser(async (user, req) => {
  if (!(await rateLimit('report:user', user.id))) return fail(429, 'rate_limited', 'Too many reports. Try again later.');
  const parsed = reportBody.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_report', parsed.error.issues[0]?.message ?? 'Invalid');
  const input = parsed.data;

  if (isRealData()) {
    const r = await createReportReal(user.id, input);
    return r.ok ? ok({ ok: true }) : fail(r.status, r.code, r.message);
  }

  // demo store
  await latency();
  const db = getDb();
  let generationId = '';
  let targetUserId: string | undefined;
  if (input.generationId) {
    const g = db.generations.get(input.generationId);
    if (!g || !g.published || g.deletedAt || g.status !== 'succeeded') return fail(404, 'not_found', 'This item is not available.');
    generationId = g.id;
    targetUserId = g.userId;
  } else {
    const name = input.username!.replace(/^@/, '').toLowerCase();
    const p = [...db.profiles.values()].find((x) => x.username.toLowerCase() === name);
    if (!p || db.users.get(p.userId)?.status !== 'active') return fail(404, 'not_found', 'This item is not available.');
    targetUserId = p.userId;
  }
  if (targetUserId === user.id) return fail(400, 'cannot_report_self', 'You cannot report your own content.');
  const dupe = [...db.reports.values()].some((r) => r.reporterId === user.id && r.status === 'pending' && (generationId ? r.generationId === generationId : !r.generationId && r.targetUserId === targetUserId));
  if (!dupe) {
    const id = newId('rpt');
    db.reports.set(id, { id, generationId, targetUserId, reporterId: user.id, reason: input.reason, note: input.details || undefined, status: 'pending', createdAt: nowIso() });
  }
  return ok({ ok: true });
}, { real: true });
