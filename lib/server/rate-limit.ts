import 'server-only';
import { headers } from 'next/headers';
import { isRealData, NotConfiguredError } from '@/lib/env';
import { createServiceClient } from '@/lib/supabase/admin';

/** Limits per action: `limit` hits per `windowSec`. Keys are hashed server-side state, never shown. */
export const LIMITS = {
  'login:ip': { limit: 20, windowSec: 15 * 60 },
  'login:email': { limit: 8, windowSec: 15 * 60 },
  'signup:ip': { limit: 5, windowSec: 60 * 60 },
  'forgot:ip': { limit: 5, windowSec: 60 * 60 },
  'forgot:email': { limit: 3, windowSec: 60 * 60 },
  'verify:email': { limit: 1, windowSec: 60 },
  'verify:ip': { limit: 10, windowSec: 60 * 60 },
  'mfa:user': { limit: 10, windowSec: 15 * 60 },
  'account:delete': { limit: 5, windowSec: 60 * 60 },
  'email:change': { limit: 5, windowSec: 60 * 60 },
  'gen:user': { limit: 12, windowSec: 60 },
  'gen:user:day': { limit: 400, windowSec: 24 * 60 * 60 },
  'ad:plan': { limit: 12, windowSec: 60 * 60 },
  'enhance:user': { limit: 30, windowSec: 24 * 60 * 60 },
  'writer:user': { limit: 40, windowSec: 24 * 60 * 60 },
  'auto:user': { limit: 40, windowSec: 24 * 60 * 60 },
  'brain:user': { limit: 60, windowSec: 60 * 60 },
  'song:user': { limit: 20, windowSec: 24 * 60 * 60 },
  'upload:user': { limit: 40, windowSec: 10 * 60 },
  'media:user': { limit: 900, windowSec: 10 * 60 },
  'scrape:user': { limit: 10, windowSec: 10 * 60 },
  'characters:user': { limit: 20, windowSec: 10 * 60 },
  'contact:ip': { limit: 5, windowSec: 60 * 60 },
  'support:user': { limit: 30, windowSec: 60 * 60 },
  'checkout:user': { limit: 10, windowSec: 10 * 60 },
  'billing:pdf': { limit: 60, windowSec: 10 * 60 },
  'support:ip': { limit: 12, windowSec: 60 * 60 },
  'agent:user': { limit: 120, windowSec: 60 * 60 },
  /** film.script_v2: rewriting one shot (one cheap Claude call each) */
  'film:rewrite': { limit: 30, windowSec: 60 * 60 },
  /** film.sfx: the writer suggests a sound for every shot (one cheap Claude call each, free for the customer) */
  'film:sfx': { limit: 20, windowSec: 60 * 60 },
  /** film.edit: joining a film on the server (free, but heavy for a small host) */
  'film:render': { limit: 10, windowSec: 60 * 60 },
  'admin:grant': { limit: 20, windowSec: 60 },
  'report:user': { limit: 10, windowSec: 60 * 60 },
  'export:user': { limit: 5, windowSec: 60 * 60 },
  'welcome:user': { limit: 10, windowSec: 60 * 60 },
  'review:user': { limit: 6, windowSec: 60 * 60 },
  'review:prompt': { limit: 60, windowSec: 60 * 60 },
} as const;
export type LimitName = keyof typeof LIMITS;

/** Client IP as seen by the hosting proxy (first hop of x-forwarded-for). */
export async function clientIp(): Promise<string> {
  const h = await headers();
  return (h.get('x-forwarded-for')?.split(',')[0] ?? h.get('x-real-ip') ?? 'unknown').trim().slice(0, 64);
}

const g = globalThis as unknown as { __vinomRate?: Map<string, { start: number; hits: number }> };
const mem = (g.__vinomRate ??= new Map());

/**
 * Counts one hit and returns true while the caller is under the limit.
 * Real mode: Postgres `rate_limit_hit` (shared by every server process). Without the service key a
 * production server throws NotConfiguredError (the route answers "not set up yet", never lets the
 * request through); local development falls back to process memory. If the database is unreachable
 * the hit counts as over the limit (fails closed).
 */
export async function rateLimit(name: LimitName, subject: string): Promise<boolean> {
  const { limit, windowSec } = LIMITS[name];
  const key = `${name}:${subject.toLowerCase()}`;
  if (isRealData()) {
    try {
      const { data, error } = await createServiceClient().rpc('rate_limit_hit', { p_key: key, p_limit: limit, p_window_sec: windowSec });
      if (error) throw error;
      return data === true;
    } catch (e) {
      if (e instanceof NotConfiguredError) {
        if (process.env.NODE_ENV !== 'production') return memoryHit(key, limit, windowSec);
        throw e;
      }
      console.error('[rate-limit] unavailable', e instanceof Error ? e.message : e);
      return false;
    }
  }
  return memoryHit(key, limit, windowSec);
}

function memoryHit(key: string, limit: number, windowSec: number) {
  const now = Date.now();
  const cur = mem.get(key);
  if (!cur || now - cur.start >= windowSec * 1000) {
    mem.set(key, { start: now, hits: 1 });
    return true;
  }
  cur.hits++;
  return cur.hits <= limit;
}
