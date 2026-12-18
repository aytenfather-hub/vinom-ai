import { latency, ok, withUser } from '@/lib/server/http';
import { getDb } from '@/lib/server/db';
import { isRealData } from '@/lib/env';
import { getRealAuth } from '@/lib/server/auth/real';
import { listRealSessions } from '@/lib/server/auth/sessions';

const pub = <T extends { userId: string }>({ userId: _u, ...rest }: T) => rest;

/** GET — the signed-in user's sessions/devices (current first). Real accounts: Supabase Auth sessions. */
export const GET = withUser(async (user) => {
  if (isRealData()) return ok({ items: await listRealSessions(user.id) });
  await latency();
  const items = getDb().sessions
    .filter((s) => s.userId === user.id)
    .sort((a, b) => Number(b.current) - Number(a.current) || b.lastActiveAt.localeCompare(a.lastActiveAt))
    .map(pub);
  return ok({ items });
}, { real: true });

/** DELETE — sign out all OTHER sessions (keeps the current one). */
export const DELETE = withUser(async (user) => {
  if (isRealData()) {
    const a = await getRealAuth();
    const before = (await listRealSessions(user.id)).length;
    const { error } = await a!.sb.auth.signOut({ scope: 'others' });
    if (error) throw error;
    const after = (await listRealSessions(user.id)).length;
    return ok({ removed: Math.max(0, before - after) });
  }
  await latency(300, 600);
  const db = getDb();
  const before = db.sessions.length;
  db.sessions = db.sessions.filter((s) => s.userId !== user.id || s.current);
  return ok({ removed: before - db.sessions.length });
}, { real: true });
