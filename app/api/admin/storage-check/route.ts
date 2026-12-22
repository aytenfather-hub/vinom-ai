import { ok, withAdmin } from '@/lib/server/http';
import { r2SelfTest } from '@/lib/server/storage/selftest';
import { writeDriver } from '@/lib/server/storage';
import { R2_ENV } from '@/lib/server/storage/r2';

/**
 * POST /api/admin/storage-check — R2 connection check on demand (write → read → delete a tiny test file).
 * Admin + 2FA. Answers with step results and the NAMES of missing settings only, never a value.
 */
export const POST = withAdmin(async () => {
  const missing = R2_ENV.filter((k) => !process.env[k] && !(k === 'R2_ACCOUNT_ID' && process.env.R2_ENDPOINT) && k !== 'R2_PUBLIC_URL');
  return ok({ driver: writeDriver(), storageDriverSetting: process.env.STORAGE_DRIVER || 'supabase', missing, result: await r2SelfTest() });
}, { real: true });
