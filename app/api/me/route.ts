import { ok } from '@/lib/server/http';
import { getSessionUser } from '@/lib/server/session';
import { buildMe } from '@/lib/server/me';
import { refreshActiveFor } from '@/lib/server/jobs';

/** Current user. Signed-out visitors get `null` with 200 (not 401) so public pages log no console errors. */
export async function GET() {
  const user = await getSessionUser();
  if (!user) return ok(null);
  await refreshActiveFor(user.id);
  return ok(buildMe(user));
}
