import { fail, ok, owned, withUser } from '@/lib/server/http';
import { getDb } from '@/lib/server/db';
import { cancelGeneration, publicGeneration } from '@/lib/server/jobs';

export const POST = withUser<{ params: Promise<{ id: string }> }>(async (user, _req, { params }) => {
  const { id } = await params;
  const gen = getDb().generations.get(id);
  if (!owned(gen, user)) return fail(404, 'not_found');
  await cancelGeneration(gen);
  return ok({ generation: publicGeneration(gen) });
});
