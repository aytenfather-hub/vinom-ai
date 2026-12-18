import { z } from 'zod';
import { fail, latency, ok, readJson } from '@/lib/server/http';

const body = z.object({ email: z.string().trim().email().max(200) });

/**
 * Mock "send reset link". Always answers the same way whether or not the email has an account
 * (no account enumeration). Phase 2: Supabase Auth resetPasswordForEmail.
 */
export async function POST(req: Request) {
  await latency(500, 900);
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_email', 'Enter a valid email');
  return ok({ ok: true });
}
