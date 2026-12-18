import { z } from 'zod';
import { fail, latency, ok, owned, withUser } from '@/lib/server/http';
import { getDb } from '@/lib/server/db';
import { isRealData } from '@/lib/env';
import { currentSessionId, revokeRealSession } from '@/lib/server/auth/sessions';

type Ctx = { params: Promise<{ id: string }> };

/** DELETE — sign out one session (owner-scoped; the current session is signed out from the user menu instead). */
export const DELETE = withUser<Ctx>(async (user, _req, { params }) => {
  const { id } = await params;
  if (isRealData()) {
    if (!z.string().uuid().safeParse(id).success) return fail(404, 'not_found');
    if (id === (await currentSessionId())) return fail(400, 'invalid', 'currentSession');
    if (!(await revokeRealSession(user.id, id))) return fail(404, 'not_found');
    return ok({ ok: true });
  }
  await latency();
  const db = getDb();
  const row = db.sessions.find((s) => s.id === id);
  if (!owned(row, user)) return fail(404, 'not_found');
  if (row.current) return fail(400, 'invalid', 'currentSession');
  db.sessions = db.sessions.filter((s) => s.id !== id);
  return ok({ ok: true });
}, { real: true });
