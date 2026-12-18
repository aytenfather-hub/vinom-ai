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

/** Public Supabase settings (safe for the browser; inlined at build time). */
export const supabasePublic = () => ({
  url: process.env.NEXT_PUBLIC_SUPABASE_URL || undefined,
  // new publishable key, or the legacy anon key name
  key: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || undefined,
});

/** Which integrations have their keys set (server-side; booleans only). */
export function integrations() {
  const pub = supabasePublic();
  return {
    supabase: Boolean(pub.url && pub.key && (read('SUPABASE_SECRET_KEY') || read('SUPABASE_SERVICE_ROLE_KEY'))),
    resend: Boolean(read('RESEND_API_KEY') && read('EMAIL_FROM')),
    fal: Boolean(read('FAL_KEY')),
    stripe: Boolean(read('STRIPE_SECRET_KEY') && read('STRIPE_WEBHOOK_SECRET')),
    stripeLive: (read('STRIPE_SECRET_KEY') ?? '').startsWith('sk_live_'),
    anthropic: Boolean(read('ANTHROPIC_API_KEY')),
  };
}
export type Integration = Exclude<keyof ReturnType<typeof integrations>, 'stripeLive'>;

export class NotConfiguredError extends Error {
  constructor(public integration: Integration) {
    super(`${integration}_not_configured`);
  }
}

/** Server-only secret getter: throws NotConfiguredError (never the value) when missing. */
export function serverSecret(name: 'SUPABASE_SECRET_KEY' | 'RESEND_API_KEY' | 'FAL_KEY' | 'STRIPE_SECRET_KEY' | 'STRIPE_WEBHOOK_SECRET' | 'ANTHROPIC_API_KEY' | 'CRON_SECRET', integration: Integration): string {
  if (typeof window !== 'undefined') throw new Error('server_only_secret');
  const v = read(name) ?? (name === 'SUPABASE_SECRET_KEY' ? read('SUPABASE_SERVICE_ROLE_KEY') : undefined);
  if (!v) throw new NotConfiguredError(integration);
  return v;
}
