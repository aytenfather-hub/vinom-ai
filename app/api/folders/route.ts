import { z } from 'zod';
import { fail, latency, ok, readJson, withUser } from '@/lib/server/http';
import { getDb, newId, nowIso } from '@/lib/server/db';
import type { Folder } from '@/lib/types';
import { createFolder, listFolders } from '@/lib/server/gen/library-real';
import { isRealData } from '@/lib/env';

/** GET /api/folders — the caller's folders with live (non-trashed) asset counts. */
export const GET = withUser(async (user) => {
  if (isRealData()) return ok(await listFolders(user.id));
  const db = getDb();
  const counts = new Map<string, number>();
  let unfiled = 0;
  for (const a of db.assets.values()) {
    if (a.userId !== user.id || a.trashedAt) continue;
    if (a.folderId) counts.set(a.folderId, (counts.get(a.folderId) ?? 0) + 1);
    else unfiled++;
  }
  const items = [...db.folders.values()]
    .filter((f) => f.userId === user.id)
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((f) => ({ ...f, count: counts.get(f.id) ?? 0 }));
  return ok({ items, unfiled });
}, { real: true });

const createBody = z.object({ name: z.string().trim().min(1).max(60) });

/** POST /api/folders { name } */
export const POST = withUser(async (user, req) => {
  await latency();
  const parsed = createBody.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_name', parsed.error.issues[0]?.message ?? 'Invalid name');
  if (isRealData()) { const r = await createFolder(user.id, parsed.data.name); return r.ok ? ok(r.data, { status: 201 }) : fail(r.status, r.code, r.message); }
  const db = getDb();
  const mine = [...db.folders.values()].filter((f) => f.userId === user.id);
  if (mine.length >= 100) return fail(400, 'too_many_folders', 'Folder limit reached');
  if (mine.some((f) => f.name.toLowerCase() === parsed.data.name.toLowerCase())) return fail(409, 'folder_exists', 'A folder with this name already exists');
  const folder: Folder = { id: newId('fld'), userId: user.id, name: parsed.data.name, createdAt: nowIso() };
  db.folders.set(folder.id, folder);
  return ok({ folder: { ...folder, count: 0 } }, { status: 201 });
}, { real: true });
