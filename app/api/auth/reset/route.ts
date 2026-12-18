import { z } from 'zod';
import { fail, latency, ok, readJson } from '@/lib/server/http';

const body = z.object({ token: z.string().min(1).max(500), password: z.string().min(8).max(200) });

/**
 * Mock password reset. Any token works except the literal "expired" (to demo the error state).
 * Phase 2: Supabase Auth verifyOtp + updateUser.
 */
export async function POST(req: Request) {
  await latency(500, 900);
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_reset', parsed.error.issues[0]?.message ?? 'Invalid');
  if (parsed.data.token === 'expired') return fail(410, 'token_expired', 'This reset link has expired');
  return ok({ ok: true });
}
