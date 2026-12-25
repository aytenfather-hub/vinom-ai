/**
 * Runs once when the server starts, in the background (never delays startup, logs no keys):
 * - Stripe: `[stripe-selftest] …` key accepted?, test/live, webhook endpoint for this site, its API version, missing events.
 *   Also `[stripe-env] …` which payment settings are present, by name only, and with a TEST key, once per build,
 *   `[checkout-probe] …`: does each payment kind open a Stripe page (lib/server/billing/checkout-probe.ts).
 * - R2: write → read → delete a tiny test file: `[r2-selftest] OK …` or `FAILED …`.
 * - Daily jobs (reminder emails, account erasure), each behind its own switch: lib/server/ops/daily-jobs.ts.
 *   Never on staging (APP_ENV=staging): it shares the live database.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  // staging shares the live database: its background jobs never start there (APP_ENV=staging)
  const { backgroundJobsAllowed } = await import('./lib/env');
  if (process.env.SUPABASE_SECRET_KEY && process.env.NODE_ENV === 'production' && !process.env.VITEST && !backgroundJobsAllowed()) {
    console.log('[daily-jobs] not started: APP_ENV=staging (this site shares the live database)');
  } else if (process.env.SUPABASE_SECRET_KEY && process.env.NODE_ENV === 'production' && !process.env.VITEST) {
    void import('./lib/server/ops/daily-jobs').then((m) => m.startDailyJobs()).catch((e) => console.error('[daily-jobs] not started:', e instanceof Error ? e.message.slice(0, 120) : e));
  }
  if (process.env.STRIPE_SECRET_KEY) {
    const has = (n: string) => (process.env[n]?.trim() ? 'yes' : 'NO');
    console.log(`[stripe-env] STRIPE_SECRET_KEY=${has('STRIPE_SECRET_KEY')} STRIPE_WEBHOOK_SECRET=${has('STRIPE_WEBHOOK_SECRET')} NEXT_PUBLIC_SITE_URL=${has('NEXT_PUBLIC_SITE_URL')} APP_ENV=${process.env.APP_ENV?.trim() || 'NOT SET'} SUPABASE=${has('SUPABASE_SECRET_KEY')}`);
    void (async () => {
      try {
        const { stripeSetupCheck, formatStripeCheck } = await import('./lib/server/billing/stripe-check');
        const r = await stripeSetupCheck();
        (r.keyOk ? console.log : console.error)(formatStripeCheck(r));
        // test keys only, once per build right after a deploy: can each payment kind open a Stripe page?
        if (r.keyOk) await (await import('./lib/server/billing/checkout-probe')).runCheckoutProbe();
      } catch (e) {
        console.error('[stripe-selftest] FAILED to run:', e instanceof Error ? e.message.slice(0, 120) : 'error');
      }
    })();
  }
  if (!process.env.R2_ACCESS_KEY_ID || !process.env.R2_BUCKET) return;
  void (async () => {
    try {
      const { r2SelfTest, formatSelfTest } = await import('./lib/server/storage/selftest');
      const r = await r2SelfTest();
      (r.ok ? console.log : console.error)(formatSelfTest(r));
    } catch (e) {
      console.error('[r2-selftest] FAILED to run:', e instanceof Error ? e.message : e);
    }
  })();
}
