import { z } from 'zod';
import { fail, latency, ok, readJson } from '@/lib/server/http';
import { getSessionUser } from '@/lib/server/session';
import { getDb } from '@/lib/server/db';

const body = z.object({ action: z.enum(['resend', 'confirm']) });
const COOLDOWN_MS = 60_000;
const g = globalThis as unknown as { __vinomVerifySent?: Map<string, number> };
const sent = (g.__vinomVerifySent ??= new Map());

/**
 * Mock email verification.
 * - resend: rate-limited to once per 60 s per user (or per anonymous browser bucket).
 * - confirm: marks the signed-in user's email as verified (stands in for clicking the link).
 */
export async function POST(req: Request) {
  await latency(300, 700);
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_action');
  const user = await getSessionUser();
  if (parsed.data.action === 'resend') {
    const key = user?.id ?? 'anon';
    const last = sent.get(key) ?? 0;
    const wait = last + COOLDOWN_MS - Date.now();
    if (wait > 0) return fail(429, 'cooldown', `Try again in ${Math.ceil(wait / 1000)}s`);
    sent.set(key, Date.now());
    return ok({ ok: true, cooldownSeconds: COOLDOWN_MS / 1000 });
  }
  if (!user) return fail(401, 'unauthorized', 'Sign in required');
  const row = getDb().users.get(user.id);
  if (row) row.emailVerified = true;
  return ok({ ok: true, emailVerified: true });
}
