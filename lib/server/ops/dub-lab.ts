import 'server-only';
import type { Json } from '@/lib/supabase/types';
import { createServiceClient } from '@/lib/supabase/admin';
import { signObject } from '@/lib/server/storage';
import { GEN_BUCKET, UPLOAD_BUCKET } from '@/lib/server/gen/storage';
import { elevenFetch } from '@/lib/server/gen/elevenlabs';

/**
 * Dubbing diagnostics on the live server (service role only), like the SFX self-test: a `job_requests` row 'dub-lab'
 * plus app_settings `selftest.dub` = { userId (an active admin), inspect?: generation ids, account?: true }.
 * `inspect` signs 30-minute links to the source video and the dubbed result of the admin's OWN dubs (nobody else's),
 * so a dub can be checked by ear and by pitch; `account` reads the ElevenLabs plan's voice slots (dubbing clones
 * each speaker into a voice). The result goes to app_settings `selftest.dub.result`, which only the service role reads.
 */
type Lab = { userId?: string; inspect?: unknown; account?: boolean };

async function inspect(userId: string, ids: string[]) {
  const db = createServiceClient();
  const out: Record<string, unknown>[] = [];
  for (const id of ids.slice(0, 5)) {
    const { data: g } = await db.from('generations').select('id, user_id, tool, params, inputs, outputs, status, created_at').eq('id', id).maybeSingle();
    if (!g || g.user_id !== userId || g.tool !== 'audio.dub') { out.push({ id, error: 'not an own dub' }); continue; }
    const inputs = (g.inputs ?? []) as { ref?: string; kind?: string }[];
    const assetId = inputs.find((i) => i.kind === 'video')?.ref?.replace(/^asset:/, '');
    const { data: a } = assetId ? await db.from('assets').select('source, storage_path, user_id').eq('id', assetId).maybeSingle() : { data: null };
    const src = a && a.user_id === userId ? await signObject(a.source === 'upload' ? UPLOAD_BUCKET : GEN_BUCKET, a.storage_path, 1800) : null;
    const outs = (g.outputs ?? []) as { path?: string }[];
    const res = outs[0]?.path ? await signObject(GEN_BUCKET, outs[0].path, 1800) : null;
    out.push({ id, params: g.params, created: g.created_at, source: src, result: res });
  }
  return out;
}

async function account() {
  const r = await elevenFetch('/user/subscription', { method: 'GET' });
  const s = r.ok ? ((await r.json()) as Record<string, unknown>) : { status: r.status };
  const pick = (k: string) => s[k] as Json;
  const v = await elevenFetch('/voices?show_legacy=false', { method: 'GET' });
  const voices = v.ok ? (((await v.json()) as { voices?: { category?: string }[] }).voices ?? []) : [];
  const byCategory: Record<string, number> = {};
  for (const x of voices) byCategory[x.category ?? '?'] = (byCategory[x.category ?? '?'] ?? 0) + 1;
  return {
    tier: pick('tier'), voice_limit: pick('voice_limit'), voice_slots_used: pick('voice_slots_used'), professional_voice_limit: pick('professional_voice_limit'),
    can_use_instant_voice_cloning: pick('can_use_instant_voice_cloning'), character_count: pick('character_count'), character_limit: pick('character_limit'), voices: byCategory,
  };
}

let running = false;
/** Ops ticker: run one queued dubbing diagnostic, if the service role asked for one. */
export async function takeAndRunDubLab(): Promise<boolean> {
  if (running) return false;
  const db = createServiceClient();
  const { data: taken } = await db.from('job_requests').delete().eq('job', 'dub-lab').select('job');
  if (!taken?.length) return false;
  running = true;
  try {
    const { data: s } = await db.from('app_settings').select('value').eq('key', 'selftest.dub').maybeSingle();
    const q = (s?.value ?? {}) as Lab;
    const { data: p } = q.userId ? await db.from('profiles').select('role, status').eq('user_id', q.userId).maybeSingle() : { data: null };
    let out: Record<string, unknown>;
    if (!q.userId || p?.role !== 'admin' || p?.status !== 'active') out = { error: 'needs an active admin userId' };
    else {
      out = {};
      const ids = Array.isArray(q.inspect) ? q.inspect.filter((x): x is string => typeof x === 'string') : [];
      if (ids.length) out.inspect = await inspect(q.userId, ids).catch((e) => ({ error: e instanceof Error ? e.message.slice(0, 200) : String(e) }));
      if (q.account) out.account = await account().catch((e) => ({ error: e instanceof Error ? e.message.slice(0, 200) : String(e) }));
    }
    await db.from('app_settings').upsert({ key: 'selftest.dub.result', value: { at: new Date().toISOString(), ...out } as unknown as Json });
    console.log('[ops] dub-lab done');
    return true;
  } finally {
    running = false;
  }
}
