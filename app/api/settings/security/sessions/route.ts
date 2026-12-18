import { latency, ok, withUser } from '@/lib/server/http';
import { getDb } from '@/lib/server/db';

const pub = <T extends { userId: string }>({ userId: _u, ...rest }: T) => rest;

/** GET — the signed-in user's sessions/devices (current first). */
export const GET = withUser(async (user) => {
  await latency();
  const items = getDb().sessions
    .filter((s) => s.userId === user.id)
    .sort((a, b) => Number(b.current) - Number(a.current) || b.lastActiveAt.localeCompare(a.lastActiveAt))
    .map(pub);
  return ok({ items });
});

/** DELETE — sign out all OTHER sessions (keeps the current one). */
export const DELETE = withUser(async (user) => {
  await latency(300, 600);
  const db = getDb();
  const before = db.sessions.length;
  db.sessions = db.sessions.filter((s) => s.userId !== user.id || s.current);
  return ok({ removed: before - db.sessions.length });
});
