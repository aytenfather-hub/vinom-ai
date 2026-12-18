import { latency, ok, withUser } from '@/lib/server/http';
import { getDb } from '@/lib/server/db';

type Ctx = { params: Promise<{ userId: string }> };

/** DELETE — unblock (only touches the caller's own block list). */
export const DELETE = withUser<Ctx>(async (user, _req, { params }) => {
  await latency();
  const { userId } = await params;
  getDb().blocks.delete(`${user.id}:${userId}`);
  return ok({ ok: true });
});
