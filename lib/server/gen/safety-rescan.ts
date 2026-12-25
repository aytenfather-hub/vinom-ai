import 'server-only';
import { createServiceClient } from '@/lib/supabase/admin';
import { getObject } from '@/lib/server/storage';
import { classifyImageSafety, featureOn, recordSafetyBlock, type SafetyPoint } from './agents';
import { safetyJpeg } from './safety';
import type { MediaKind } from './types';

/**
 * Re-check files that went out without a safety check (the 22–25 Dec 2026 video outage, see safety.ts).
 * The queue is public.safety_rescans (service role only). Run by the site's generations sweep, a few files per run,
 * behind the switch safety.rescan. A clean file is marked clean. A blocked file is hidden (a result: the generation is
 * soft-deleted; an upload: moved to the trash, never erased), recorded for the admin like any block, and raised as an
 * admin alert. A file that still cannot be checked is retried on later runs, up to MAX_TRIES.
 */
export const MAX_TRIES = 5;

type Row = { id: number; point: SafetyPoint; ref: string; user_id: string; kind: MediaKind; bucket: string; path: string; tries: number };
export type RescanVerdict = 'clean' | 'blocked' | 'retry' | 'failed';

/** What one checked file means for its queue row (pure; tested). */
export function rescanVerdict(v: { explicit: boolean; minor_sexual: boolean } | null, tries: number): RescanVerdict {
  if (v === null) return tries + 1 >= MAX_TRIES ? 'failed' : 'retry';
  return v.explicit || v.minor_sexual ? 'blocked' : 'clean';
}

export async function rescanMissed(limit = 3): Promise<{ clean: number; blocked: number; pending: number }> {
  const out = { clean: 0, blocked: 0, pending: 0 };
  if (!(await featureOn('safety.rescan').catch(() => false))) return out;
  const sb = createServiceClient();
  const { data } = await sb.from('safety_rescans' as never).select('id, point, ref, user_id, kind, bucket, path, tries').eq('status', 'queued').order('id').limit(limit);
  for (const r of (data ?? []) as Row[]) {
    let verdict: RescanVerdict;
    let category: string | null = null;
    try {
      const bytes = await getObject(r.bucket, r.path);
      if (!bytes) verdict = 'failed'; // the file is gone (deleted by its owner): nothing left to check
      else {
        const jpeg = await safetyJpeg(r.kind, bytes);
        const v = jpeg ? await classifyImageSafety(r.user_id, r.ref, jpeg) : null;
        verdict = rescanVerdict(v, r.tries);
        category = v?.category ?? null;
      }
    } catch (e) {
      console.warn('[safety-rescan] could not check', r.id, e instanceof Error ? e.message.slice(0, 160) : e);
      verdict = rescanVerdict(null, r.tries);
    }
    if (verdict === 'blocked') {
      const now = new Date().toISOString();
      if (r.point === 'result') await sb.from('generations').update({ deleted_at: now }).eq('id', r.ref);
      else if (r.point === 'upload') await sb.from('assets').update({ trashed_at: now }).eq('id', r.ref);
      await recordSafetyBlock(r.user_id, r.point, category ?? 'sexualised', r.ref);
      await sb.rpc('raise_admin_alert', {
        p_kind: 'safety_rescan_blocked', p_severity: 'critical', p_title: 'A file that missed the safety check was blocked on re-check and hidden',
        p_details: { point: r.point, ref: r.ref, category }, p_dedupe: `safety_rescan:${r.ref}`,
      }).then(undefined, () => undefined);
    }
    const done = verdict === 'clean' || verdict === 'blocked' || verdict === 'failed';
    await sb.from('safety_rescans' as never).update({
      status: verdict === 'retry' ? 'queued' : verdict, tries: r.tries + 1, category, ...(done ? { done_at: new Date().toISOString() } : {}),
    } as never).eq('id', r.id);
    if (verdict === 'clean') out.clean++; else if (verdict === 'blocked') out.blocked++; else if (verdict === 'retry') out.pending++;
  }
  return out;
}
