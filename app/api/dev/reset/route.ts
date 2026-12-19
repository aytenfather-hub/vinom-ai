import { fail, ok } from '@/lib/server/http';
import { resetDb } from '@/lib/server/db';
import { devToolsAllowed } from '@/lib/env';

/** Reset demo data (dev / demo mode only). */
export async function POST() {
  if (!devToolsAllowed()) return fail(404, 'not_found'); // closed in production, always
  resetDb();
  return ok({ ok: true });
}
