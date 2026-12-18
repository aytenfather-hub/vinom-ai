import { z } from 'zod';
import { fail, latency, ok, readJson } from '@/lib/server/http';
import { setSession } from '@/lib/server/session';
import { getDb } from '@/lib/server/db';
import { DEMO_USERS } from '@/lib/server/seed';

const body = z.object({ email: z.string().email().max(200), password: z.string().min(1).max(200) });

/** Demo login: any email/password works. Emails containing "admin" → admin demo, "free" → free demo, else Pro demo. */
export async function POST(req: Request) {
  await latency(300, 700);
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_credentials', 'Enter a valid email and password');
  const db = getDb();
  const email = parsed.data.email.toLowerCase();
  const existing = [...db.users.values()].find((u) => u.email === email);
  const id = existing?.id ?? (email.includes('admin') ? DEMO_USERS.admin : email.includes('free') ? DEMO_USERS.free : DEMO_USERS.pro);
  await setSession(id);
  return ok({ ok: true, userId: id });
}
