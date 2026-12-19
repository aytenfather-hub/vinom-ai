import { z } from 'zod';
import { fail, ok, readJson, withAdmin } from '@/lib/server/http';
import { isRealData } from '@/lib/env';
import { setSpendCap } from '@/lib/server/gen/admin';

/** POST /api/admin/spend-cap { capUsd, reason } — the daily provider spend cap (all providers, USD). Admin + 2FA, audited. */
const body = z.object({ capUsd: z.number().min(0.5).max(200), reason: z.string().trim().min(5).max(300) });

export const POST = withAdmin(async (admin, req) => {
  if (!isRealData()) return fail(409, 'demo_mode', 'No provider spend in demo mode');
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_body', parsed.error.issues[0]?.message);
  return ok(await setSpendCap(admin, Math.round(parsed.data.capUsd * 100) / 100, parsed.data.reason));
}, { real: true });
