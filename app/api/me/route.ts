import { ok, withUser } from '@/lib/server/http';
import { buildMe } from '@/lib/server/me';
import { refreshActiveFor } from '@/lib/server/jobs';

export const GET = withUser(async (user) => {
  await refreshActiveFor(user.id);
  return ok(buildMe(user));
});
