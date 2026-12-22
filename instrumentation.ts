/**
 * Runs once when the server starts. If the R2 settings are present, a background R2 connection check
 * (write → read → delete a tiny test file) is written to the runtime log: `[r2-selftest] OK …` or `FAILED …`.
 * It never delays startup and logs no keys. Without R2 settings it does nothing.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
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
