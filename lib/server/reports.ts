import 'server-only';
import { z } from 'zod';
import { createServiceClient } from '@/lib/supabase/admin';
import { REPORT_REASONS } from '@/lib/types';

/**
 * "Report" (Terms 12.3, AUP 6): a signed-in user reports a public item (published generation) or a public profile.
 * Real data: one row in public.reports, written with the service role after these checks (RLS is bypassed, so they
 * are all here): the item must be public, nobody can report themselves, and an open report from the same person on
 * the same item is not repeated (the call still answers ok). A report about minors raises a critical admin alert
 * (emailed by the alerts job). The reporter's identity is never shown to the reported user.
 */
export const reportBody = z.object({
  generationId: z.string().trim().min(1).max(80).optional(),
  username: z.string().trim().min(1).max(40).optional(),
  reason: z.enum(REPORT_REASONS),
  details: z.string().trim().max(1000).optional(),
}).refine((b) => !!b.generationId !== !!b.username, { message: 'Report one item or one profile' });
export type ReportInput = z.infer<typeof reportBody>;

export type ReportResult =
  | { ok: true; id: string; duplicate: boolean }
  | { ok: false; status: number; code: string; message: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const notFound: ReportResult = { ok: false, status: 404, code: 'not_found', message: 'This item is not available.' };
const self: ReportResult = { ok: false, status: 400, code: 'cannot_report_self', message: 'You cannot report your own content.' };

export async function createReportReal(reporterId: string, input: ReportInput): Promise<ReportResult> {
  const sb = createServiceClient();
  let generationId: string | null = null;
  let targetUserId: string;

  if (input.generationId) {
    if (!UUID.test(input.generationId)) return notFound;
    const { data: g, error } = await sb.from('generations').select('id, user_id, published, deleted_at, status').eq('id', input.generationId).maybeSingle();
    if (error) throw error;
    // only what other people can actually see: published, not deleted, finished
    if (!g || !g.published || g.deleted_at || g.status !== 'succeeded') return notFound;
    generationId = g.id;
    targetUserId = g.user_id;
  } else {
    const username = input.username!.replace(/^@/, '').toLowerCase();
    const { data: p, error } = await sb.from('profiles').select('user_id, status').eq('username', username).maybeSingle();
    if (error) throw error;
    if (!p || p.status !== 'active') return notFound;
    targetUserId = p.user_id;
  }
  if (targetUserId === reporterId) return self;

  // one open report per reporter and item (or profile): a second click is a no-op that still answers ok
  let dupe = sb.from('reports').select('id').eq('reporter_id', reporterId).eq('status', 'open');
  dupe = generationId ? dupe.eq('generation_id', generationId) : dupe.eq('target_user_id', targetUserId).is('generation_id', null);
  const { data: existing, error: dupeErr } = await dupe.limit(1).maybeSingle();
  if (dupeErr) throw dupeErr;
  if (existing) return { ok: true, id: existing.id, duplicate: true };

  const { data: row, error } = await sb.from('reports').insert({
    reporter_id: reporterId, generation_id: generationId, target_user_id: targetUserId, reason: input.reason,
    details: input.details ? input.details.slice(0, 1000) : null, status: 'open',
  }).select('id').single();
  if (error || !row) throw new Error(`report insert failed: ${error?.message}`);

  if (input.reason === 'minors') {
    const { error: alertErr } = await sb.rpc('raise_admin_alert', {
      p_kind: 'content_report_minor', p_severity: 'critical', p_title: 'A user reported content involving minors — review now',
      p_details: { report_id: row.id, generation_id: generationId, target_user_id: targetUserId }, p_dedupe: `report_minor:${row.id}`,
    });
    if (alertErr) console.error('[reports] alert not raised', alertErr.message.slice(0, 160));
  } else if (input.reason === 'non_consensual') {
    // AUP 6: intimate images of real people are prioritised too — one warning per reported item
    const { error: alertErr } = await sb.rpc('raise_admin_alert', {
      p_kind: 'content_report_ncii', p_severity: 'warning', p_title: 'A user reported a real person shown without consent',
      p_details: { report_id: row.id, generation_id: generationId, target_user_id: targetUserId }, p_dedupe: `report_ncii:${generationId ?? targetUserId}`,
    });
    if (alertErr) console.error('[reports] alert not raised', alertErr.message.slice(0, 160));
  }
  return { ok: true, id: row.id, duplicate: false };
}
