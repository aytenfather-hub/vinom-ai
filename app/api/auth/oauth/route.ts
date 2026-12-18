import { z } from 'zod';
import { fail, latency, ok, readJson } from '@/lib/server/http';
import { setSession } from '@/lib/server/session';
import { DEMO_USERS } from '@/lib/server/seed';

const body = z.object({ provider: z.enum(['google', 'apple']) });

/** Mock "Continue with Google / Apple": signs in as the Pro demo user. Phase 2: Supabase OAuth. */
export async function POST(req: Request) {
  await latency(500, 900);
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_provider');
  await setSession(DEMO_USERS.pro);
  return ok({ ok: true, userId: DEMO_USERS.pro, provider: parsed.data.provider });
}
