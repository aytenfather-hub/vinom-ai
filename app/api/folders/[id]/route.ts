import { z } from 'zod';
import { fail, latency, ok, owned, readJson, withUser } from '@/lib/server/http';
import { getDb } from '@/lib/server/db';

const send = <T,>(r: { ok: true; data: T } | { ok: false; status: number; code: string; message: string }) => (r.ok ? ok(r.data) : fail(r.status, r.code, r.message));
import { deleteFolder, renameFolder } from '@/lib/server/gen/library-real';
import { isRealData } from '@/lib/env';

type Ctx = { params: Promise<{ id: string }> };
const renameBody = z.object({ name: z.string().trim().min(1).max(60) });

/** PATCH /api/folders/:id { name } — owner only (404 otherwise). */
export const PATCH = withUser<Ctx>(async (user, req, { params }) => {
  await latency();
  if (isRealData()) {
    const body = renameBody.safeParse(await readJson(req));
    if (!body.success) return fail(400, 'invalid_name', body.error.issues[0]?.message ?? 'Invalid name');
    return send(await renameFolder(user.id, (await params).id, body.data.name));
  }
  const db = getDb();
  const f = db.folders.get((await params).id);
  if (!owned(f, user)) return fail(404, 'not_found');
  const parsed = renameBody.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_name', parsed.error.issues[0]?.message ?? 'Invalid name');
  const clash = [...db.folders.values()].some((x) => x.userId === user.id && x.id !== f.id && x.name.toLowerCase() === parsed.data.name.toLowerCase());
  if (clash) return fail(409, 'folder_exists', 'A folder with this name already exists');
  f.name = parsed.data.name;
  return ok({ folder: f });
}, { real: true });

/** DELETE /api/folders/:id — assets inside are kept and become unfiled. */
export const DELETE = withUser<Ctx>(async (user, _req, { params }) => {
  await latency();
  if (isRealData()) return send(await deleteFolder(user.id, (await params).id));
  const db = getDb();
  const id = (await params).id;
  const f = db.folders.get(id);
  if (!owned(f, user)) return fail(404, 'not_found');
  let moved = 0;
  for (const a of db.assets.values()) if (a.userId === user.id && a.folderId === id) { a.folderId = undefined; moved++; }
  db.folders.delete(id);
  return ok({ ok: true, moved });
}, { real: true });
