import 'server-only';
import { serverSecret } from '@/lib/env';
import { createServiceClient } from '@/lib/supabase/admin';
import type { Json } from '@/lib/supabase/types';
import { estimateElevenCredits, lowCreditsFloor, parseElevenSubscription, PAUSE_BELOW, type ElevenQuota } from './quota-math';

export { estimateElevenCredits, PAUSE_BELOW, type ElevenQuota } from './quota-math';

/**
 * ElevenLabs monthly credits (Starter: 30,000). Read from GET /v1/user/subscription — a free call that uses
 * no credits — and kept in providers.config.quota for 'elevenlabs', so every server process and the admin
 * page see the same snapshot. Read: on the 5-minute cron, after every audio job, on the admin page and
 * before an audio job when the snapshot is more than a minute old.
 *
 *   ≥ app_settings elevenlabs.alert_pct (80) → one warning alert per billing cycle (emailed to the admin)
 *   < app_settings elevenlabs.alert_remaining (8,000) credits left → one warning alert per billing cycle (emailed)
 *   < PAUSE_BELOW credits left              → one critical alert; audio models pause by themselves, the user sees
 *                                              a friendly message and no ✦ are held or charged
 *
 * If the key cannot read the subscription (no "User → Read" permission) the quota is unknown: audio keeps
 * working, a job that hits the limit mid-way is refunded automatically and pauses audio for 30 minutes.
 */
const API = 'https://api.elevenlabs.io/v1/user/subscription';
const MEM_TTL_MS = 30_000;
const EXHAUSTED_HOLD_MS = 30 * 60_000;

const g = globalThis as unknown as { __vinomElevenQuota?: { q: ElevenQuota | null; at: number }; __vinomElevenQuotaInflight?: Promise<ElevenQuota | null> };

async function readStored(): Promise<ElevenQuota | null> {
  const { data } = await createServiceClient().from('providers').select('config').eq('id', 'elevenlabs').maybeSingle();
  const q = (data?.config as { quota?: ElevenQuota } | null)?.quota;
  return q && typeof q === 'object' ? q : null;
}

async function store(q: ElevenQuota) {
  const sb = createServiceClient();
  const { data } = await sb.from('providers').select('config').eq('id', 'elevenlabs').maybeSingle();
  const config = { ...((data?.config as Record<string, unknown> | null) ?? {}), quota: q };
  const { error } = await sb.from('providers').update({ config: config as unknown as NonNullable<Json> }).eq('id', 'elevenlabs');
  if (error) console.error('[quota] store failed', error.message);
  g.__vinomElevenQuota = { q, at: Date.now() };
}

async function alertFor(q: ElevenQuota) {
  if (q.limit === null || q.used === null || q.pct === null) return;
  const sb = createServiceClient();
  const cycle = q.resetAt ? q.resetAt.slice(0, 10) : new Date().toISOString().slice(0, 7);
  const details = { used: q.used, limit: q.limit, remaining: q.remaining, pct: q.pct, reset_at: q.resetAt, tier: q.tier } as Json;
  const fmt = (n: number) => n.toLocaleString('en-US');
  if (q.exhausted) {
    await sb.rpc('raise_admin_alert', {
      p_kind: 'provider_quota_exhausted', p_severity: 'critical',
      p_title: `ElevenLabs credits used up (${fmt(q.used)} / ${fmt(q.limit)}): audio models are paused until ${q.resetAt?.slice(0, 10) ?? 'the plan renews'}`,
      p_details: details, p_dedupe: `elevenlabs_quota_out:${cycle}`,
    });
  }
  const { data: floor } = await sb.rpc('setting_numeric', { p_key: 'elevenlabs.alert_remaining' });
  const minLeft = lowCreditsFloor(floor);
  if (q.remaining !== null && q.remaining < minLeft) {
    await sb.rpc('raise_admin_alert', {
      p_kind: 'provider_quota_low', p_severity: 'warning',
      p_title: `ElevenLabs: only ${fmt(q.remaining)} credits left (under ${fmt(minLeft)}). Renews ${q.resetAt?.slice(0, 10) ?? 'with the plan'}`,
      p_details: details, p_dedupe: `elevenlabs_quota_low:${cycle}`,
    });
  }
  const { data: pct } = await sb.rpc('setting_numeric', { p_key: 'elevenlabs.alert_pct' });
  const alertPct = Number(pct ?? 80) || 80;
  if (q.pct >= alertPct) {
    await sb.rpc('raise_admin_alert', {
      p_kind: 'provider_quota_near', p_severity: 'warning',
      p_title: `ElevenLabs credits at ${Math.floor(q.pct)}% (${fmt(q.used)} / ${fmt(q.limit)}, ${fmt(q.remaining ?? 0)} left)`,
      p_details: details, p_dedupe: `elevenlabs_quota_near:${cycle}`,
    });
  }
}

/** Ask ElevenLabs now (free), store and alert. Never throws: an error is kept in the snapshot. */
export async function refreshElevenQuota(): Promise<ElevenQuota | null> {
  if (g.__vinomElevenQuotaInflight) return g.__vinomElevenQuotaInflight;
  const run = (async () => {
    let apiKey: string;
    try {
      apiKey = serverSecret('ELEVENLABS_API_KEY', 'elevenlabs');
    } catch {
      return null; // not configured on this server: nothing to watch
    }
    const prev = await readStored().catch(() => null);
    let q: ElevenQuota;
    try {
      const res = await fetch(API, { headers: { 'xi-api-key': apiKey }, signal: AbortSignal.timeout(10_000), cache: 'no-store' });
      const text = await res.text();
      if (!res.ok) {
        const perm = res.status === 401 || res.status === 403;
        q = {
          ...(prev ?? emptyQuota()),
          checkedAt: new Date().toISOString(),
          error: perm ? 'missing_permission' : `http_${res.status}`,
          errorDetail: text.slice(0, 200),
        };
        if (perm) {
          await createServiceClient().rpc('raise_admin_alert', {
            p_kind: 'provider_quota_unreadable', p_severity: 'warning',
            p_title: 'ElevenLabs credits cannot be read: give the API key the "User → Read" permission',
            p_details: { status: res.status } as Json, p_dedupe: `elevenlabs_quota_unreadable:${new Date().toISOString().slice(0, 10)}`,
          });
        }
      } else {
        q = parseElevenSubscription(JSON.parse(text), new Date());
      }
    } catch (e) {
      q = { ...(prev ?? emptyQuota()), checkedAt: new Date().toISOString(), error: 'network', errorDetail: (e as Error).message.slice(0, 200) };
    }
    // a limit hit mid-job keeps audio paused for a while even when the numbers cannot be read
    if (q.error && prev?.exhaustedUntil && Date.parse(prev.exhaustedUntil) > Date.now()) {
      q.exhausted = true;
      q.exhaustedUntil = prev.exhaustedUntil;
    }
    await store(q);
    if (!q.error) await alertFor(q).catch((e) => console.error('[quota] alert failed', (e as Error).message));
    return q;
  })();
  g.__vinomElevenQuotaInflight = run;
  try {
    return await run;
  } finally {
    g.__vinomElevenQuotaInflight = undefined;
  }
}

/**
 * The current snapshot. Re-read from ElevenLabs when older than `maxAgeMs` or when the plan has renewed
 * since; otherwise from memory (30 s) or the database. Never throws.
 */
export async function getElevenQuota(maxAgeMs = 60_000): Promise<ElevenQuota | null> {
  try {
    const mem = g.__vinomElevenQuota;
    let q = mem && Date.now() - mem.at < MEM_TTL_MS ? mem.q : await readStored();
    if (!mem || Date.now() - mem.at >= MEM_TTL_MS) g.__vinomElevenQuota = { q, at: Date.now() };
    const age = q?.checkedAt ? Date.now() - Date.parse(q.checkedAt) : Infinity;
    const renewed = !!q?.resetAt && Date.parse(q.resetAt) <= Date.now();
    if (age > maxAgeMs || renewed) q = (await refreshElevenQuota()) ?? q;
    return q;
  } catch (e) {
    console.error('[quota] read failed', (e as Error).message);
    return null;
  }
}

/** True when audio should be paused right now (credits used up, or a recent mid-job limit). */
export function audioPaused(q: ElevenQuota | null): boolean {
  if (!q) return false;
  if (q.exhaustedUntil && Date.parse(q.exhaustedUntil) > Date.now()) return true;
  return q.exhausted && !(q.resetAt && Date.parse(q.resetAt) <= Date.now());
}

/** A job failed with ElevenLabs "quota_exceeded": pause audio now and read the real numbers. */
export async function markElevenExhausted(detail: string) {
  const prev = await readStored().catch(() => null);
  const q: ElevenQuota = { ...(prev ?? emptyQuota()), exhausted: true, exhaustedUntil: new Date(Date.now() + EXHAUSTED_HOLD_MS).toISOString(), checkedAt: prev?.checkedAt ?? null };
  await store(q);
  await createServiceClient().rpc('raise_admin_alert', {
    p_kind: 'provider_quota_exhausted', p_severity: 'critical',
    p_title: 'ElevenLabs refused a job: credits used up. Audio models are paused; the user was refunded',
    p_details: { error: detail.slice(0, 300) } as Json,
    p_dedupe: `elevenlabs_quota_out:${q.resetAt ? q.resetAt.slice(0, 10) : new Date().toISOString().slice(0, 7)}`,
  });
  await refreshElevenQuota();
}

function emptyQuota(): ElevenQuota {
  return { used: null, limit: null, remaining: null, pct: null, resetAt: null, tier: null, status: null, exhausted: false, checkedAt: null };
}
