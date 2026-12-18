import { fail, ok, owned, withUser } from '@/lib/server/http';
import { getDb } from '@/lib/server/db';
import { cancelGeneration, publicGeneration } from '@/lib/server/jobs';
import { isRealData } from '@/lib/env';
import { cancelGeneration as cancelReal, toGenerations } from '@/lib/server/gen/engine';

/** Cancel a running generation: the provider job is stopped and the credits are refunded in full. */
export const POST = withUser<{ params: Promise<{ id: string }> }>(async (user, _req, { params }) => {
  const { id } = await params;
  if (isRealData()) {
    if (!/^[0-9a-f-]{36}$/i.test(id)) return fail(404, 'not_found');
    const row = await cancelReal(user.id, id);
    if (!row) return fail(404, 'not_found');
    const [gen] = await toGenerations([row]);
    return ok({ generation: gen });
  }
  const gen = getDb().generations.get(id);
  if (!owned(gen, user)) return fail(404, 'not_found');
  await cancelGeneration(gen);
  return ok({ generation: publicGeneration(gen) });
}, { real: true });
