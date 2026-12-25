/**
 * Supabase Free plan limits (supabase.com/docs/guides/platform/billing-on-supabase, Dec 2026) and how close VINOM is.
 * Only what the database can measure itself is here. Egress (5 GB a month) is reported by Supabase only in its
 * dashboard and Management API, which needs an account-wide token that also opens the owner's other projects,
 * so the admin page links to the dashboard for it instead of guessing a number.
 */
export const MB = 1024 * 1024;
export const GB = 1024 * MB;
export const ALERT_PCT = 70;
export const CRITICAL_PCT = 90;

export const FREE_LIMITS = {
  dbSize: 500 * MB,          // database size per project
  storageSize: 1 * GB,       // Supabase Storage (files in its buckets; R2 is separate)
  realtimePeak: 200,         // Realtime concurrent peak connections
  mau: 50_000,               // monthly active users
  egress: 5 * GB,            // not measurable here (see above)
} as const;

export type UsageSnapshot = {
  at: string; db_bytes: number; storage_bytes: number; storage_by_bucket?: Record<string, number>;
  db_connections: number; max_connections: number; realtime_subscriptions: number | null; mau: number; users: number;
  peak?: { db_connections: number | null; realtime_subscriptions: number | null; samples: number };
};

export type MeterId = 'dbSize' | 'storageSize' | 'dbConnections' | 'realtime' | 'mau' | 'egress';
export type Meter = { id: MeterId; used: number | null; limit: number; unit: 'bytes' | 'count'; pct: number | null; level: 'ok' | 'warn' | 'critical' | 'unknown'; peak?: number | null };

const level = (pct: number | null): Meter['level'] => (pct == null ? 'unknown' : pct >= CRITICAL_PCT ? 'critical' : pct >= ALERT_PCT ? 'warn' : 'ok');
const meter = (id: MeterId, used: number | null, limit: number, unit: Meter['unit'], peak?: number | null): Meter => {
  const basis = peak ?? used;
  const pct = basis == null || !limit ? null : Math.round((basis / limit) * 1000) / 10;
  return { id, used, limit, unit, pct, level: level(pct), ...(peak !== undefined ? { peak } : {}) };
};

/** The meters the admin page shows; peaks (this month) are used for the connection limits. */
export function meters(s: UsageSnapshot): Meter[] {
  return [
    meter('dbSize', s.db_bytes, FREE_LIMITS.dbSize, 'bytes'),
    meter('storageSize', s.storage_bytes, FREE_LIMITS.storageSize, 'bytes'),
    meter('dbConnections', s.db_connections, s.max_connections, 'count', Math.max(s.peak?.db_connections ?? 0, s.db_connections)),
    meter('realtime', s.realtime_subscriptions, FREE_LIMITS.realtimePeak, 'count', s.realtime_subscriptions == null ? null : Math.max(s.peak?.realtime_subscriptions ?? 0, s.realtime_subscriptions)),
    meter('mau', s.mau, FREE_LIMITS.mau, 'count'),
    meter('egress', null, FREE_LIMITS.egress, 'bytes'),
  ];
}

/** Meters at or past 70% (each alerts once a month per level). */
export function alertsFor(ms: Meter[], now = new Date()): { id: MeterId; pct: number; severity: 'warning' | 'critical'; dedupe: string }[] {
  const month = now.toISOString().slice(0, 7);
  return ms.filter((m) => m.pct != null && m.pct >= ALERT_PCT).map((m) => {
    const severity = (m.pct as number) >= CRITICAL_PCT ? 'critical' : 'warning';
    return { id: m.id, pct: m.pct as number, severity, dedupe: `usage:${m.id}:${month}:${severity}` };
  });
}
