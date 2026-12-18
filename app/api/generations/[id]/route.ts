import { fail, ok, owned, readJson, withUser } from '@/lib/server/http';
import { getDb, nowIso } from '@/lib/server/db';
import { publicGeneration, refreshGeneration } from '@/lib/server/jobs';

type Ctx = { params: Promise<{ id: string }> };

export const GET = withUser<Ctx>(async (user, _req, { params }) => {
  const { id } = await params;
  const gen = getDb().generations.get(id);
  if (!owned(gen, user) || gen.deletedAt) return fail(404, 'not_found');
  await refreshGeneration(gen);
  return ok({ generation: publicGeneration(gen) });
});

/** PATCH { favorite?: boolean, published?: boolean } */
export const PATCH = withUser<Ctx>(async (user, req, { params }) => {
  const { id } = await params;
  const gen = getDb().generations.get(id);
  if (!owned(gen, user) || gen.deletedAt) return fail(404, 'not_found');
  const body = await readJson<{ favorite?: unknown; published?: unknown }>(req);
  if (typeof body.favorite === 'boolean') gen.favorite = body.favorite;
  if (typeof body.published === 'boolean') {
    if (body.published && gen.status !== 'succeeded') return fail(400, 'not_ready');
    gen.published = body.published;
  }
  return ok({ generation: publicGeneration(gen) });
});

/** Soft delete (assets from it go to Trash for 30 days). */
export const DELETE = withUser<Ctx>(async (user, _req, { params }) => {
  const { id } = await params;
  const db = getDb();
  const gen = db.generations.get(id);
  if (!owned(gen, user) || gen.deletedAt) return fail(404, 'not_found');
  if (gen.status === 'queued' || gen.status === 'running') return fail(409, 'still_running', 'Cancel the generation first');
  gen.deletedAt = nowIso();
  for (const a of db.assets.values()) if (a.generationId === id && a.userId === user.id) a.trashedAt = nowIso();
  return ok({ ok: true });
});
