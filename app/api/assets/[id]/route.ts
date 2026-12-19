import { fail, ok, owned, readJson, withUser } from '@/lib/server/http';
import { getDb, nowIso } from '@/lib/server/db';
import { assetWithGeneration } from '@/lib/server/library';

const send = <T,>(r: { ok: true; data: T } | { ok: false; status: number; code: string; message: string }) => (r.ok ? ok(r.data) : fail(r.status, r.code, r.message));
import { deleteAsset, getAssetDetail, patchAsset } from '@/lib/server/gen/library-real';
import { isRealData } from '@/lib/env';

type Ctx = { params: Promise<{ id: string }> };

export const GET = withUser<Ctx>(async (user, _req, { params }) => {
  if (isRealData()) return send(await getAssetDetail(user.id, (await params).id));
  const a = getDb().assets.get((await params).id);
  if (!owned(a, user)) return fail(404, 'not_found');
  // + folder name and the source generation (prompt/model) when the caller owns it
  return ok(assetWithGeneration(a, user));
}, { real: true });

/** PATCH { name?, favorite?, folderId?: string|null, trashed?: boolean } */
export const PATCH = withUser<Ctx>(async (user, req, { params }) => {
  if (isRealData()) return send(await patchAsset(user.id, (await params).id, await readJson(req)));
  const db = getDb();
  const a = db.assets.get((await params).id);
  if (!owned(a, user)) return fail(404, 'not_found');
  const b = await readJson<{ name?: unknown; favorite?: unknown; folderId?: unknown; trashed?: unknown }>(req);
  if (typeof b.name === 'string' && b.name.trim()) a.name = b.name.trim().slice(0, 160);
  if (typeof b.favorite === 'boolean') a.favorite = b.favorite;
  if (b.folderId === null) a.folderId = undefined;
  if (typeof b.folderId === 'string') {
    if (db.folders.get(b.folderId)?.userId !== user.id) return fail(404, 'folder_not_found');
    a.folderId = b.folderId;
  }
  if (typeof b.trashed === 'boolean') a.trashedAt = b.trashed ? nowIso() : undefined;
  return ok({ asset: a });
}, { real: true });

/** Permanent delete — only allowed from Trash. */
export const DELETE = withUser<Ctx>(async (user, _req, { params }) => {
  if (isRealData()) return send(await deleteAsset(user.id, (await params).id));
  const db = getDb();
  const id = (await params).id;
  const a = db.assets.get(id);
  if (!owned(a, user)) return fail(404, 'not_found');
  if (!a.trashedAt) return fail(409, 'not_in_trash', 'Move to trash first');
  db.assets.delete(id);
  return ok({ ok: true });
}, { real: true });
