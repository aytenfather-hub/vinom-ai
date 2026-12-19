import { z } from 'zod';
import { fail, latency, ok, readJson, withUser } from '@/lib/server/http';
import { getDb, newId, nowIso } from '@/lib/server/db';
import type { Asset } from '@/lib/types';
import { ensureLibraryDemo } from '@/lib/server/library';
import { isRealData } from '@/lib/env';
import { rateLimit } from '@/lib/server/rate-limit';
import { listAssets, uploadAsset } from '@/lib/server/gen/assets';

const send = <T,>(r: { ok: true; data: T } | { ok: false; status: number; code: string; message: string }) => (r.ok ? ok(r.data) : fail(r.status, r.code, r.message));
import { bulkAssets } from '@/lib/server/gen/library-real';

/**
 * GET /api/assets?kind=image|video|audio&source=upload|generation&folderId=..|unfiled=1&favorite=1&trash=1&q=..
 *   &since=7d|30d|90d&sort=newest|oldest|name|size&limit=..
 * Trash shows items trashed within 30 days (older ones are purged). Also returns per-tab `counts` for the caller.
 */
export const GET = withUser(async (user, req) => {
  if (isRealData()) return ok(await listAssets(user.id, new URL(req.url).searchParams));
  ensureLibraryDemo();
  const sp = new URL(req.url).searchParams;
  const db = getDb();
  const cutoff = Date.now() - 30 * 864e5;
  for (const [id, a] of db.assets) if (a.trashedAt && Date.parse(a.trashedAt) < cutoff) db.assets.delete(id);
  const mine = [...db.assets.values()].filter((a) => a.userId === user.id);
  const live = mine.filter((a) => !a.trashedAt);
  const counts = {
    all: live.length,
    image: live.filter((a) => a.kind === 'image').length,
    video: live.filter((a) => a.kind === 'video').length,
    audio: live.filter((a) => a.kind === 'audio').length,
    uploads: live.filter((a) => a.source === 'upload').length,
    favorites: live.filter((a) => a.favorite).length,
    trash: mine.length - live.length,
  };
  const trash = sp.get('trash') === '1';
  let rows = trash ? mine.filter((a) => !!a.trashedAt) : live;
  const kind = sp.get('kind'); if (kind) rows = rows.filter((a) => a.kind === kind);
  const source = sp.get('source'); if (source) rows = rows.filter((a) => a.source === source);
  const folderId = sp.get('folderId'); if (folderId) rows = rows.filter((a) => a.folderId === folderId);
  if (sp.get('unfiled') === '1') rows = rows.filter((a) => !a.folderId);
  if (sp.get('favorite') === '1') rows = rows.filter((a) => a.favorite);
  const since = { '7d': 7, '30d': 30, '90d': 90 }[sp.get('since') ?? ''];
  if (since) { const from = Date.now() - since * 864e5; rows = rows.filter((a) => Date.parse(a.createdAt) >= from); }
  const q = sp.get('q')?.trim().toLowerCase();
  if (q) {
    const prompts = new Map<string, string>();
    for (const a of rows) if (a.generationId) prompts.set(a.id, db.generations.get(a.generationId)?.prompt.toLowerCase() ?? '');
    rows = rows.filter((a) => a.name.toLowerCase().includes(q) || prompts.get(a.id)?.includes(q));
  }
  const sort = sp.get('sort') ?? 'newest';
  if (trash) rows.sort((a, b) => (b.trashedAt ?? '').localeCompare(a.trashedAt ?? ''));
  else if (sort === 'oldest') rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  else if (sort === 'name') rows.sort((a, b) => a.name.localeCompare(b.name));
  else if (sort === 'size') rows.sort((a, b) => b.sizeBytes - a.sizeBytes);
  else rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const limit = Math.min(500, Math.max(1, Number(sp.get('limit') ?? 200) || 200));
  return ok({ items: rows.slice(0, limit), total: rows.length, counts });
}, { real: true });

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
  const parsed = upload.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_upload', parsed.error.issues[0]?.message ?? 'Invalid upload');
  const d = parsed.data;
  if (isRealData()) {
    // real mode: bytes checked by magic numbers, stored in the private `uploads` bucket
    if (!(await rateLimit('upload:user', user.id))) return fail(429, 'rate_limited', 'Too many uploads. Wait a moment.');
    const r = await uploadAsset(user.id, d);
    return r.ok ? ok({ asset: r.asset }, { status: 201 }) : fail(r.status, r.code, r.message);
  }
  await latency(300, 700);
  const db = getDb();
  if (d.folderId && db.folders.get(d.folderId)?.userId !== user.id) return fail(404, 'folder_not_found');
  const asset: Asset = {
    id: newId('ast'), userId: user.id, kind: d.kind, source: 'upload', name: d.name, url: d.dataUrl,
    thumbUrl: d.kind === 'image' ? d.dataUrl : undefined, width: d.width, height: d.height, durationSec: d.durationSec,
    sizeBytes: Math.round(d.dataUrl.length * 0.75), favorite: false, folderId: d.folderId, createdAt: nowIso(),
  };
  db.assets.set(asset.id, asset);
  return ok({ asset }, { status: 201 });
}, { real: true });

const bulk = z.object({
  ids: z.array(z.string().max(80)).min(1).max(500),
  action: z.enum(['favorite', 'unfavorite', 'trash', 'restore', 'move', 'delete']),
  folderId: z.string().max(64).nullable().optional(),
});

/** PATCH /api/assets — bulk: { ids: string[], action: 'favorite'|'unfavorite'|'trash'|'restore'|'move'|'delete', folderId? } */
export const PATCH = withUser(async (user, req) => {
  const parsed = bulk.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_body', parsed.error.issues[0]?.message ?? 'Invalid body');
  const { ids, action, folderId } = parsed.data;
  if (isRealData()) return send(await bulkAssets(user.id, ids, action, folderId));
  const db = getDb();
  if (action === 'move' && folderId && db.folders.get(folderId)?.userId !== user.id) return fail(404, 'folder_not_found');
  let n = 0;
  for (const id of ids) {
    const a = db.assets.get(id);
    if (!a || a.userId !== user.id) continue;
    n++;
    if (action === 'favorite') a.favorite = true;
    else if (action === 'unfavorite') a.favorite = false;
    else if (action === 'trash') a.trashedAt = nowIso();
    else if (action === 'restore') a.trashedAt = undefined;
    else if (action === 'move') a.folderId = folderId ?? undefined;
    else if (action === 'delete') { if (a.trashedAt) db.assets.delete(id); else n--; }
  }
  return ok({ ok: true, affected: n });
}, { real: true });
