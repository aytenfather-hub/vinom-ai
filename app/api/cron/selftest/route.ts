import { fail, ok } from '@/lib/server/http';
import { cronGuard } from '@/lib/server/cron';
import { createServiceClient } from '@/lib/supabase/admin';
import { toUser } from '@/lib/server/auth/real';
import { startGeneration } from '@/lib/server/gen/engine';
import { GEN_BUCKET, UPLOAD_BUCKET } from '@/lib/server/gen/storage';
import { auditReal } from '@/lib/server/gen/admin';
import { autoPick, type AutoNeed } from '@/lib/server/gen/auto-pick';
import { enhancePrompt, writeSong } from '@/lib/server/gen/agents';
import type { SongDialect, SongTemplate } from '@/lib/songs/catalog';
import { BrandKitInput, brandLine, getBrandKit, learnedPreferences, nextSteps, saveBrandKit } from '@/lib/server/brain';
import { createServiceClient as svc } from '@/lib/supabase/admin';

/**
 * POST with `Authorization: Bearer <CRON_SECRET>` (sent only by the database, from Vault: private.call_site_cron).
 * Runs ONE queued end-to-end self-test of a studio request, as the owner of an input file, through the normal
 * path (price on the server, atomic charge, refund on failure). Guard rails:
 *  - the request must be queued in app_settings `selftest.request` (service role only) less than 15 minutes ago,
 *    and it is consumed on read: one request, one run;
 *  - the file's owner must be an active admin (the owner pays with their own credits, like pressing Generate);
 *  - `inputMode: 'signed'` sends the file's signed Storage link (what older screens sent), `asset` sends `asset:<id>`.
 * Every run is written to the audit log.
 */
type Queued = {
  assetId: string; inputMode?: 'asset' | 'signed'; label?: string; tool: string; prompt?: string; params: Record<string, unknown>; requestedAt: string;
  /** test a model that is still off (the only way a new model gets its first real run) */
  modelOff?: boolean;
  /** optional second file of the same admin, sent as the end frame */
  endAssetId?: string;
  /** optional voice file of the same admin (lip-sync), sent as the audio input */
  audioAssetId?: string;
  /** instead of a generation: one real «تلقائي ✨» pick for this admin (works while studio.auto_pick is off) */
  autoPick?: AutoNeed;
  /** instead of a generation: one real «المخ» round trip (save kit → enhance with it → learned → next), then restore */
  brain?: { kit: unknown; prompt: string };
  /** instead of a generation: one real lyrics draft (Claude Haiku) for the songs studio (works while studio.songs is off) */
  song?: { idea: string; template: SongTemplate; dialect: SongDialect };
};

export async function POST(req: Request) {
  const denied = cronGuard(req);
  if (denied) return denied;
  const sb = createServiceClient();
  const { data: rows } = await sb.from('app_settings').delete().eq('key', 'selftest.request').select('value');
  const q = (rows?.[0]?.value ?? null) as unknown as Queued | null;
  if (!q) return ok({ ran: false, reason: 'nothing_queued' });
  if (!q.requestedAt || Date.now() - Date.parse(q.requestedAt) > 15 * 60_000) return fail(410, 'expired', 'Self-test request is too old');

  const { data: asset } = await sb.from('assets').select('id, user_id, kind, source, storage_path, trashed_at').eq('id', q.assetId).maybeSingle();
  if (!asset || asset.trashed_at) return fail(404, 'not_found', 'Input file not found');
  const { data: profile } = await sb.from('profiles').select('*').eq('user_id', asset.user_id).maybeSingle();
  if (!profile || profile.role !== 'admin' || profile.status !== 'active') return fail(403, 'forbidden', 'Self-tests run only on an admin’s own files');
  const { data: au } = await sb.auth.admin.getUserById(asset.user_id);
  if (!au?.user) return fail(404, 'not_found', 'Owner not found');
  const user = toUser(au.user, profile);

  if (q.brain) {
    const before = await svc().from('brand_kits').select('*').eq('user_id', user.id).maybeSingle();
    try {
      const kit = BrandKitInput.parse(q.brain.kit);
      const saved = await saveBrandKit(user.id, kit);
      const read = await getBrandKit(user.id);
      const line = brandLine(read);
      const enhanced = await enhancePrompt(user.id, q.brain.prompt, 'image', { brand: line }).catch((e) => `ERROR ${e instanceof Error ? e.message : e}`);
      const learned = await learnedPreferences(user.id);
      const next = await nextSteps(user.id);
      await auditReal(user, 'selftest.brain', 'user', user.id, { saved, line, learnedTotal: learned.total });
      return ok({ ran: true, saved, read, line, enhanced, learned, next: next.steps.map((s) => s.id) });
    } finally {
      if (before.data) await svc().from('brand_kits').upsert(before.data);
      else await svc().from('brand_kits').delete().eq('user_id', user.id);
    }
  }

  if (q.song) {
    const draft = await writeSong(user.id, q.song).catch((e) => ({ error: e instanceof Error ? e.message : String(e) }));
    await auditReal(user, 'selftest.song_lyrics', 'user', user.id, { input: q.song, ok: !('error' in draft) });
    return ok({ ran: true, draft });
  }

  if (q.autoPick) {
    const pick = await autoPick(user.id, q.autoPick);
    await auditReal(user, 'selftest.auto_pick', 'model', pick?.model ?? 'none', { need: q.autoPick, pick });
    return ok({ ran: true, pick });
  }

  let url = `asset:${asset.id}`;
  if (q.inputMode === 'signed') {
    const bucket = asset.source === 'upload' ? UPLOAD_BUCKET : GEN_BUCKET;
    const { data: s } = await sb.storage.from(bucket).createSignedUrl(asset.storage_path, 600);
    if (!s?.signedUrl) return fail(500, 'sign_failed', 'Could not sign the input');
    url = s.signedUrl;
  }
  const inputs: { kind: string; url: string; label?: string }[] = [{ kind: asset.kind, url, label: q.label ?? 'start' }];
  if (q.endAssetId) inputs.push({ kind: 'image', url: `asset:${q.endAssetId}`, label: 'end' }); // ownership checked by the engine
  if (q.audioAssetId) inputs.push({ kind: 'audio', url: `asset:${q.audioAssetId}` }); // ownership checked by the engine
  const body = { tool: q.tool, prompt: q.prompt ?? '', params: q.params, inputs };
  const r = await startGeneration(user, body, { testModelOff: q.modelOff === true });
  await auditReal(user, 'selftest.generation', 'generation', r.ok ? r.generation.id : q.assetId, {
    assetId: asset.id, inputMode: q.inputMode ?? 'asset', tool: q.tool, model: q.params.model, modelOff: q.modelOff === true, ok: r.ok, ...(r.ok ? { cost: r.generation.cost } : { code: r.code, message: r.message }),
  });
  return r.ok
    ? ok({ ran: true, generationId: r.generation.id, status: r.generation.status, cost: r.generation.cost })
    : fail(r.status, r.code, r.message);
}
