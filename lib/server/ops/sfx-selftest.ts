import 'server-only';
import type { Json } from '@/lib/supabase/types';
import { createServiceClient } from '@/lib/supabase/admin';
import { getBrandKit } from '@/lib/server/brain';
import { enhanceSoundEffect } from '@/lib/server/gen/agents';
import { sfxProviderPrompt } from '@/lib/server/gen/sfx-guard';
import { run as runEleven } from '@/lib/server/gen/elevenlabs';

/**
 * Sound effects «تحسين» end to end on the live server, charging nobody: the real SFX enhancer (the admin's brand-kit
 * name as a name to remove), the real text the generator gets, ElevenLabs and the Scribe check, called directly
 * (no credits, no generation row). Asked by the service role only: a `job_requests` row 'sfx-selftest' plus
 * app_settings `selftest.sfx` = { userId (an active admin), ideas[], seconds }. The result goes to
 * app_settings `selftest.sfx.result`. Also used by /api/cron/selftest (sfxEnhance).
 */
export async function sfxSelftest(userId: string, ideas: string[], secondsIn = 3, generate = true) {
  const seconds = Math.min(10, Math.max(1, Number(secondsIn) || 3));
  const kit = await getBrandKit(userId).catch(() => null);
  const names = kit?.name ? [kit.name] : [];
  const results: Record<string, unknown>[] = [];
  for (const idea of ideas.slice(0, 6)) {
    const row: Record<string, unknown> = { idea };
    try {
      const e = await enhanceSoundEffect(null, idea, seconds, names);
      Object.assign(row, { enhanced: e.prompt, enhancedLen: e.prompt.length, suggestMusic: e.music });
      if (generate) {
        const sent = await sfxProviderPrompt(null, e.prompt, 'selftest-sfx', names);
        Object.assign(row, { sent: sent.text, sentLen: sent.text.length, source: sent.source });
        const route = { model: 'eleven-sfx', provider: 'elevenlabs' as const, providerModel: 'sound-generation', providerModelWithImage: null, priority: 0, versioned: false };
        const r = await runEleven(route, { generationId: 'selftest-sfx', tool: 'audio.sfx', model: 'eleven-sfx', kind: 'audio', prompt: sent.text, params: { duration: seconds, variations: 1, speechGuard: true, sfxSource: sent.source }, inputs: [] });
        Object.assign(row, { generated: r.mode === 'sync' ? r.files.length : 0, bytes: r.mode === 'sync' ? r.files[0]?.bytes.length : 0, speechRetries: r.meta.speechRetries, unchecked: r.meta.speechUnchecked ?? 0, credits: r.credits });
      }
    } catch (err) {
      row.error = err instanceof Error ? err.message.slice(0, 300) : String(err);
    }
    results.push(row);
  }
  return { seconds, names, results };
}

let running = false;
/** Ops ticker: run one queued sound-effects self-test, if the service role asked for one. */
export async function takeAndRunSfxSelftest(): Promise<boolean> {
  if (running) return false;
  const db = createServiceClient();
  const { data: taken } = await db.from('job_requests').delete().eq('job', 'sfx-selftest').select('job');
  if (!taken?.length) return false;
  running = true;
  try {
    const { data: s } = await db.from('app_settings').select('value').eq('key', 'selftest.sfx').maybeSingle();
    const q = (s?.value ?? {}) as { userId?: string; ideas?: unknown; seconds?: number; generate?: boolean };
    const ideas = Array.isArray(q.ideas) ? q.ideas.filter((x): x is string => typeof x === 'string' && x.trim().length > 0) : [];
    const { data: p } = q.userId ? await db.from('profiles').select('role, status').eq('user_id', q.userId).maybeSingle() : { data: null };
    const out = !q.userId || p?.role !== 'admin' || p?.status !== 'active' || !ideas.length
      ? { error: 'needs an active admin userId and ideas' }
      : await sfxSelftest(q.userId, ideas, q.seconds, q.generate !== false);
    await db.from('app_settings').upsert({ key: 'selftest.sfx.result', value: { at: new Date().toISOString(), ...out } as unknown as Json });
    console.log('[ops] sfx self-test done', 'results' in out ? out.results.length : out.error);
    return true;
  } finally {
    running = false;
  }
}
