/**
 * VINOM AI — one place that reads environment variables.
 * Secrets are read on the server only; nothing here ever logs a value.
 * Every integration is optional at boot: a feature whose keys are missing reports itself as
 * not configured (and the UI shows it as "coming soon") instead of crashing the app.
 */

/** Demo mode = Phase-1 mock data (the preview site). Real data needs it OFF. */
export const isDemoMode = () => process.env.NEXT_PUBLIC_DEMO_MODE === 'true';

export type AppEnv = 'preview' | 'staging' | 'production' | 'development';
export const appEnv = (): AppEnv => {
  const v = process.env.APP_ENV;
  if (v === 'preview' || v === 'staging' || v === 'production') return v;
  return process.env.NODE_ENV === 'production' ? 'preview' : 'development';
};

const read = (name: string) => {
  const v = process.env[name];
  return v && v.trim() ? v.trim() : undefined;
};

/**
 * The site's own background jobs (daily backup, billing reminders, account erasure, the generations sweep, admin
 * alert emails, queued self-tests). Staging shares the live database, so it must never run them: it would take
 * the live site's turn (claim_job_run) without the keys to do the work. Off only when APP_ENV=staging.
 */
export const backgroundJobsAllowed = (env: string | undefined = process.env.APP_ENV) => env?.trim() !== 'staging';

/** Public Supabase settings (safe for the browser; inlined at build time). */
export const supabasePublic = () => ({
  url: process.env.NEXT_PUBLIC_SUPABASE_URL || undefined,
  // new publishable key, or the legacy anon key name
  key: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || undefined,
});

/**
 * Where user data lives.
 * - `demo`: Phase-1 in-memory mock (preview site, local dev and tests without Supabase settings).
 * - `supabase`: real accounts and data (staging, production).
 * A production build that is not explicitly in demo mode is always `supabase`: missing keys then
 * surface as "not configured" errors instead of silently showing mock data on a real site.
 */
export type DataMode = 'demo' | 'supabase';
export const dataMode = (): DataMode => {
  if (isDemoMode()) return 'demo';
  const p = supabasePublic();
  if (p.url && p.key) return 'supabase';
  return process.env.NODE_ENV === 'production' ? 'supabase' : 'demo';
};
export const isRealData = () => dataMode() === 'supabase';

/** Public origin of this deployment, used for auth email links (no trailing slash). */
export const siteUrl = () => (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/+$/, '');

/** Which integrations have their keys set (server-side; booleans only). */
export function integrations() {
  const pub = supabasePublic();
  return {
    supabase: Boolean(pub.url && pub.key && (read('SUPABASE_SECRET_KEY') || read('SUPABASE_SERVICE_ROLE_KEY'))),
    resend: Boolean(read('RESEND_API_KEY') && read('EMAIL_FROM')),
    replicate: Boolean(read('REPLICATE_API_TOKEN')),
    fal: Boolean(read('FAL_KEY')),
    elevenlabs: Boolean(read('ELEVENLABS_API_KEY')),
    stripe: Boolean(read('STRIPE_SECRET_KEY') && read('STRIPE_WEBHOOK_SECRET')),
    stripeLive: (read('STRIPE_SECRET_KEY') ?? '').startsWith('sk_live_'),
    anthropic: Boolean(read('ANTHROPIC_API_KEY')),
  };
}
export type Integration = Exclude<keyof ReturnType<typeof integrations>, 'stripeLive'>;

/** Optional read-only fal key that may read the account balance (the generation key usually may not). */
export const hasFalBillingKey = () => Boolean(read('FAL_BILLING_KEY'));

export class NotConfiguredError extends Error {
  constructor(public integration: Integration) {
    super(`${integration}_not_configured`);
  }
}

/** Server-only secret getter: throws NotConfiguredError (never the value) when missing. */
export function serverSecret(name: 'SUPABASE_SECRET_KEY' | 'RESEND_API_KEY' | 'EMAIL_FROM' | 'SEND_EMAIL_HOOK_SECRET' | 'FAL_KEY' | 'FAL_BILLING_KEY' | 'REPLICATE_API_TOKEN' | 'ELEVENLABS_API_KEY' | 'STRIPE_SECRET_KEY' | 'STRIPE_WEBHOOK_SECRET' | 'ANTHROPIC_API_KEY' | 'CRON_SECRET', integration: Integration): string {
  if (typeof window !== 'undefined') throw new Error('server_only_secret');
  const v = read(name) ?? (name === 'SUPABASE_SECRET_KEY' ? read('SUPABASE_SERVICE_ROLE_KEY') : undefined);
  if (!v) throw new NotConfiguredError(integration);
  return v;
}

/**
 * Dev-only tools (demo-user switcher, demo data reset, /dev pages): only in a local `next dev` with mock data.
 * Closed in every production build, whatever NEXT_PUBLIC_DEMO_MODE says, and whenever real data is on.
 */
export const devToolsAllowed = () => process.env.NODE_ENV !== 'production' && !isRealData();
