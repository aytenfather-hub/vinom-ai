import { fail, latency, ok, owned, withUser } from '@/lib/server/http';
import { getDb, nowIso } from '@/lib/server/db';
import { extrasFor } from '@/lib/server/settings';

type Ctx = { params: Promise<{ id: string }> };

/** DELETE — revoke a key (kept in the list as revoked for the audit trail). */
export const DELETE = withUser<Ctx>(async (user, _req, { params }) => {
  await latency();
  const { id } = await params;
  const key = getDb().apiKeys.get(id);
  if (!owned(key, user)) return fail(404, 'not_found');
  key.revokedAt = key.revokedAt ?? nowIso();
  delete extrasFor(user.id).apiKeyHashes[id];
  return ok({ ok: true });
});
