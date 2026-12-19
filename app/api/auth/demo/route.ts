import { fail, ok, readJson } from '@/lib/server/http';
import { setSession } from '@/lib/server/session';
import { DEMO_USERS } from '@/lib/server/seed';
import { devToolsAllowed } from '@/lib/env';

/** Demo-user switcher (Free / Pro / Admin). Local `next dev` with mock data only. */
export async function POST(req: Request) {
  if (!devToolsAllowed()) return fail(404, 'not_found'); // closed in production, always
  const { as } = await readJson<{ as?: string }>(req);
  const id = DEMO_USERS[as as keyof typeof DEMO_USERS];
  if (!id) return fail(400, 'invalid_demo_user');
  await setSession(id);
  return ok({ ok: true, userId: id });
}
