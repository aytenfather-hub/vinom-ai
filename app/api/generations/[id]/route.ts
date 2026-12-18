import { fail, ok, owned, readJson, withUser } from '@/lib/server/http';
import { getDb, nowIso } from '@/lib/server/db';
import { publicGeneration, refreshGeneration } from '@/lib/server/jobs';
import { isRealData } from '@/lib/env';
import { createServiceClient } from '@/lib/supabase/admin';
import { refreshRow, toGenerations } from '@/lib/server/gen/engine';
import { getOwnGeneration } from '@/lib/server/gen/api';

type Ctx = { params: Promise<{ id: string }> };
const uuid = /^[0-9a-f-]{36}$/i;

export const GET = withUser<Ctx>(async (user, _req, { params }) => {
  const { id } = await params;
  if (isRealData()) {
    if (!uuid.test(id)) return fail(404, 'not_found');
    const row = await getOwnGeneration(user.id, id);
    if (!row) return fail(404, 'not_found');
    await refreshRow(row);
    const fresh = await getOwnGeneration(user.id, id);
    const [gen] = await toGenerations([fresh ?? row]);
    return ok({ generation: gen });
  }
  const gen = getDb().generations.get(id);
  if (!owned(gen, user) || gen.deletedAt) return fail(404, 'not_found');
  await refreshGeneration(gen);
  return ok({ generation: publicGeneration(gen) });
}, { real: true });

/** PATCH { favorite?: boolean, published?: boolean } */
export const PATCH = withUser<Ctx>(async (user, req, { params }) => {
  const { id } = await params;
  const body = await readJson<{ favorite?: unknown; published?: unknown }>(req);
  if (isRealData()) {
    if (!uuid.test(id)) return fail(404, 'not_found');
    const row = await getOwnGeneration(user.id, id);
    if (!row) return fail(404, 'not_found');
    const patch: { favorite?: boolean; published?: boolean } = {};
    if (typeof body.favorite === 'boolean') patch.favorite = body.favorite;
    if (typeof body.published === 'boolean') {
      if (body.published && row.status !== 'succeeded') return fail(400, 'not_ready');
      patch.published = body.published;
    }
    if (Object.keys(patch).length) await createServiceClient().from('generations').update(patch).eq('id', id).eq('user_id', user.id);
    const [gen] = await toGenerations([{ ...row, ...patch }]);
    return ok({ generation: gen });
  }
  const gen = getDb().generations.get(id);
  if (!owned(gen, user) || gen.deletedAt) return fail(404, 'not_found');
  if (typeof body.favorite === 'boolean') gen.favorite = body.favorite;
  if (typeof body.published === 'boolean') {
    if (body.published && gen.status !== 'succeeded') return fail(400, 'not_ready');
    gen.published = body.published;
  }
  return ok({ generation: publicGeneration(gen) });
}, { real: true });

/** Soft delete (assets from it go to Trash for 30 days). */
export const DELETE = withUser<Ctx>(async (user, _req, { params }) => {
  const { id } = await params;
  if (isRealData()) {
    if (!uuid.test(id)) return fail(404, 'not_found');
    const row = await getOwnGeneration(user.id, id);
    if (!row) return fail(404, 'not_found');
    if (row.status === 'queued' || row.status === 'running') return fail(409, 'still_running', 'Cancel the generation first');
    const sb = createServiceClient();
    const now = new Date().toISOString();
    await sb.from('generations').update({ deleted_at: now, published: false }).eq('id', id).eq('user_id', user.id);
    await sb.from('assets').update({ trashed_at: now }).eq('generation_id', id).eq('user_id', user.id);
    return ok({ ok: true });
  }
  const db = getDb();
  const gen = db.generations.get(id);
  if (!owned(gen, user) || gen.deletedAt) return fail(404, 'not_found');
  if (gen.status === 'queued' || gen.status === 'running') return fail(409, 'still_running', 'Cancel the generation first');
  gen.deletedAt = nowIso();
  for (const a of db.assets.values()) if (a.generationId === id && a.userId === user.id) a.trashedAt = nowIso();
  return ok({ ok: true });
}, { real: true });
