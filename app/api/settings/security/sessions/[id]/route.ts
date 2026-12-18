import { fail, latency, ok, owned, withUser } from '@/lib/server/http';
import { getDb } from '@/lib/server/db';

type Ctx = { params: Promise<{ id: string }> };

/** DELETE — sign out one session (owner-scoped; the current session is signed out from the user menu instead). */
export const DELETE = withUser<Ctx>(async (user, _req, { params }) => {
  await latency();
  const { id } = await params;
  const db = getDb();
  const row = db.sessions.find((s) => s.id === id);
  if (!owned(row, user)) return fail(404, 'not_found');
  if (row.current) return fail(400, 'invalid', 'currentSession');
  db.sessions = db.sessions.filter((s) => s.id !== id);
  return ok({ ok: true });
});
