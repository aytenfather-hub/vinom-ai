import { z } from 'zod';
import { fail, latency, ok, readJson, withUser } from '@/lib/server/http';
import { getDb, newId, nowIso } from '@/lib/server/db';
import type { Asset } from '@/lib/types';

/**
 * GET /api/assets?kind=image|video|audio&source=upload|generation&folderId=..&favorite=1&trash=1&q=..&limit=..
 * Trash shows items trashed within 30 days (older ones are purged).
 */
export const GET = withUser((user, req) => {
  const sp = new URL(req.url).searchParams;
  const db = getDb();
  const cutoff = Date.now() - 30 * 864e5;
  for (const [id, a] of db.assets) if (a.trashedAt && Date.parse(a.trashedAt) < cutoff) db.assets.delete(id);
  const trash = sp.get('trash') === '1';
  let rows = [...db.assets.values()].filter((a) => a.userId === user.id && (trash ? !!a.trashedAt : !a.trashedAt));
  const kind = sp.get('kind'); if (kind) rows = rows.filter((a) => a.kind === kind);
  const source = sp.get('source'); if (source) rows = rows.filter((a) => a.source === source);
  const folderId = sp.get('folderId'); if (folderId) rows = rows.filter((a) => a.folderId === folderId);
  if (sp.get('favorite') === '1') rows = rows.filter((a) => a.favorite);
  const q = sp.get('q')?.toLowerCase(); if (q) rows = rows.filter((a) => a.name.toLowerCase().includes(q));
  rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const limit = Math.min(500, Number(sp.get('limit') ?? 200));
  return ok({ items: rows.slice(0, limit), total: rows.length });
});

const upload = z.object({
  name: z.string().min(1).max(160),
  kind: z.enum(['image', 'video', 'audio']),
  /** data: URL (demo storage; Phase 2 → Supabase Storage signed upload) */
  dataUrl: z.string().max(8_000_000).regex(/^data:(image|video|audio)\//),
  width: z.number().int().positive().max(20000).optional(),
  height: z.number().int().positive().max(20000).optional(),
  durationSec: z.number().positive().max(3600).optional(),
  folderId: z.string().max(64).optional(),
});

/** POST /api/assets — upload (max ~6 MB in the demo) */
export const POST = withUser(async (user, req) => {
  await latency(300, 700);
  const parsed = upload.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_upload', parsed.error.issues[0]?.message ?? 'Invalid upload');
  const d = parsed.data;
  const db = getDb();
  if (d.folderId && db.folders.get(d.folderId)?.userId !== user.id) return fail(404, 'folder_not_found');
  const asset: Asset = {
    id: newId('ast'), userId: user.id, kind: d.kind, source: 'upload', name: d.name, url: d.dataUrl,
    thumbUrl: d.kind === 'image' ? d.dataUrl : undefined, width: d.width, height: d.height, durationSec: d.durationSec,
    sizeBytes: Math.round(d.dataUrl.length * 0.75), favorite: false, folderId: d.folderId, createdAt: nowIso(),
  };
  db.assets.set(asset.id, asset);
  return ok({ asset }, { status: 201 });
});

/** PATCH /api/assets — bulk: { ids: string[], action: 'favorite'|'unfavorite'|'trash'|'restore'|'move'|'delete', folderId? } */
export const PATCH = withUser(async (user, req) => {
  const { ids, action, folderId } = await readJson<{ ids?: string[]; action?: string; folderId?: string | null }>(req);
  if (!Array.isArray(ids) || !ids.length) return fail(400, 'no_ids');
  const db = getDb();
  if (action === 'move' && folderId && db.folders.get(folderId)?.userId !== user.id) return fail(404, 'folder_not_found');
  let n = 0;
  for (const id of ids.slice(0, 500)) {
    const a = db.assets.get(id);
    if (!a || a.userId !== user.id) continue;
    n++;
    if (action === 'favorite') a.favorite = true;
    else if (action === 'unfavorite') a.favorite = false;
    else if (action === 'trash') a.trashedAt = nowIso();
    else if (action === 'restore') a.trashedAt = undefined;
    else if (action === 'move') a.folderId = folderId ?? undefined;
    else if (action === 'delete' && a.trashedAt) db.assets.delete(id);
  }
  return ok({ ok: true, affected: n });
});
