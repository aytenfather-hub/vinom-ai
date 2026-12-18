import { fail, ok, readJson } from '@/lib/server/http';
import { setSession } from '@/lib/server/session';
import { DEMO_USERS } from '@/lib/server/seed';
import { isRealData } from '@/lib/env';

/** Demo-user switcher (Free / Pro / Admin). Enabled in dev or when NEXT_PUBLIC_DEMO_MODE=true. */
export async function POST(req: Request) {
  if (isRealData() || (process.env.NODE_ENV === 'production' && process.env.NEXT_PUBLIC_DEMO_MODE !== 'true')) return fail(404, 'not_found');
  const { as } = await readJson<{ as?: string }>(req);
  const id = DEMO_USERS[as as keyof typeof DEMO_USERS];
  if (!id) return fail(400, 'invalid_demo_user');
  await setSession(id);
  return ok({ ok: true, userId: id });
}
