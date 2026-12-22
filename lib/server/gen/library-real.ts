import 'server-only';
import { createServiceClient } from '@/lib/supabase/admin';
import type { Asset, Folder } from '@/lib/types';
import { toAssets } from './assets';
import { UPLOAD_BUCKET } from './storage';
import { plainPath, removeObjects } from '@/lib/server/storage';

/**
 * Files library on Supabase (real mode): single asset, bulk actions and folders.
 * Every query is scoped to the caller (`user_id = userId`): another user's id is a plain "not found".
 */
type R<T> = { ok: true; data: T } | { ok: false; status: number; code: string; message: string };
const no = (status: number, code: string, message = code): { ok: false; status: number; code: string; message: string } => ({ ok: false, status, code, message });
const UUID = /^[0-9a-f-]{36}$/i;

export async function getAssetDetail(userId: string, id: string): Promise<R<{ asset: Asset; folder: { id: string; name: string } | null; generation: unknown }>> {
  if (!UUID.test(id)) return no(404, 'not_found');
  const sb = createServiceClient();
  const { data: row } = await sb.from('assets').select('*').eq('id', id).eq('user_id', userId).maybeSingle();
  if (!row) return no(404, 'not_found');
  const [asset] = await toAssets([row]);
  const folder = row.folder_id ? (await sb.from('folders').select('id, name').eq('id', row.folder_id).eq('user_id', userId).maybeSingle()).data : null;
  let generation = null;
  if (row.generation_id) {
    const { data: g } = await sb.from('generations').select('id, prompt, model_slug, tool, cost, created_at, params, deleted_at').eq('id', row.generation_id).eq('user_id', userId).maybeSingle();
    if (g && !g.deleted_at) generation = { id: g.id, prompt: g.prompt, model: g.model_slug, tool: g.tool, cost: g.cost, createdAt: g.created_at, params: g.params };
  }
  return { ok: true, data: { asset, folder: folder ?? null, generation } };
}

async function ownFolder(userId: string, folderId: string) {
  if (!UUID.test(folderId)) return false;
  const { data } = await createServiceClient().from('folders').select('id').eq('id', folderId).eq('user_id', userId).maybeSingle();
  return !!data;
}

export async function patchAsset(userId: string, id: string, b: { name?: unknown; favorite?: unknown; folderId?: unknown; trashed?: unknown }): Promise<R<{ asset: Asset }>> {
  if (!UUID.test(id)) return no(404, 'not_found');
  const sb = createServiceClient();
  const patch: { name?: string; favorite?: boolean; folder_id?: string | null; trashed_at?: string | null } = {};
  if (typeof b.name === 'string' && b.name.trim()) patch.name = b.name.trim().slice(0, 160);
  if (typeof b.favorite === 'boolean') patch.favorite = b.favorite;
  if (b.folderId === null) patch.folder_id = null;
  if (typeof b.folderId === 'string') {
    if (!(await ownFolder(userId, b.folderId))) return no(404, 'folder_not_found');
    patch.folder_id = b.folderId;
  }
  if (typeof b.trashed === 'boolean') patch.trashed_at = b.trashed ? new Date().toISOString() : null;
  const q = sb.from('assets');
  const { data: row } = Object.keys(patch).length
    ? await q.update(patch).eq('id', id).eq('user_id', userId).select('*').maybeSingle()
    : await q.select('*').eq('id', id).eq('user_id', userId).maybeSingle();
  if (!row) return no(404, 'not_found');
  const [asset] = await toAssets([row]);
  return { ok: true, data: { asset } };
}

/** Permanent delete (only from Trash). An upload's file is removed from Storage; a result stays in History. */
export async function deleteAsset(userId: string, id: string): Promise<R<{ ok: true }>> {
  if (!UUID.test(id)) return no(404, 'not_found');
  const sb = createServiceClient();
  const { data: row } = await sb.from('assets').select('id, source, storage_path, trashed_at').eq('id', id).eq('user_id', userId).maybeSingle();
  if (!row) return no(404, 'not_found');
  if (!row.trashed_at) return no(409, 'not_in_trash', 'Move to trash first');
  await removeRows(userId, [row]);
  return { ok: true, data: { ok: true } };
}

async function removeRows(userId: string, rows: { id: string; source: string; storage_path: string }[]) {
  const sb = createServiceClient();
  const { error } = await sb.from('assets').delete().in('id', rows.map((r) => r.id)).eq('user_id', userId);
  if (error) throw error;
  const files = rows.filter((r) => r.source === 'upload' && plainPath(r.storage_path).startsWith(`${userId}/`)).map((r) => r.storage_path);
  if (files.length) await removeObjects(UPLOAD_BUCKET, files);
}

export async function bulkAssets(userId: string, ids: string[], action: 'favorite' | 'unfavorite' | 'trash' | 'restore' | 'move' | 'delete', folderId?: string | null): Promise<R<{ ok: true; affected: number }>> {
  const valid = ids.filter((x) => UUID.test(x));
  if (!valid.length) return { ok: true, data: { ok: true, affected: 0 } };
  if (action === 'move' && folderId && !(await ownFolder(userId, folderId))) return no(404, 'folder_not_found');
  const sb = createServiceClient();
  const base = () => sb.from('assets');
  if (action === 'delete') {
    const { data: rows } = await base().select('id, source, storage_path').in('id', valid).eq('user_id', userId).not('trashed_at', 'is', null);
    if (rows?.length) await removeRows(userId, rows);
    return { ok: true, data: { ok: true, affected: rows?.length ?? 0 } };
  }
  const patch =
    action === 'favorite' ? { favorite: true }
    : action === 'unfavorite' ? { favorite: false }
    : action === 'trash' ? { trashed_at: new Date().toISOString() }
    : action === 'restore' ? { trashed_at: null }
    : { folder_id: folderId ?? null };
  const { data, error } = await base().update(patch).in('id', valid).eq('user_id', userId).select('id');
  if (error) throw error;
  return { ok: true, data: { ok: true, affected: data?.length ?? 0 } };
}

// ---------------------------------------------------------------- folders
export async function listFolders(userId: string) {
  const sb = createServiceClient();
  const [{ data: folders }, { data: assets }] = await Promise.all([
    sb.from('folders').select('id, user_id, name, created_at').eq('user_id', userId).order('name'),
    sb.from('assets').select('folder_id').eq('user_id', userId).is('trashed_at', null).limit(5000),
  ]);
  const counts = new Map<string, number>();
  let unfiled = 0;
  for (const a of assets ?? []) {
    if (a.folder_id) counts.set(a.folder_id, (counts.get(a.folder_id) ?? 0) + 1);
    else unfiled++;
  }
  const items = (folders ?? []).map((f) => ({ id: f.id, userId: f.user_id, name: f.name, createdAt: f.created_at, count: counts.get(f.id) ?? 0 }));
  return { items, unfiled };
}

const sameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export async function createFolder(userId: string, name: string): Promise<R<{ folder: Folder & { count: number } }>> {
  const sb = createServiceClient();
  const { data: mine } = await sb.from('folders').select('id, name').eq('user_id', userId);
  if ((mine?.length ?? 0) >= 100) return no(400, 'too_many_folders', 'Folder limit reached');
  if (mine?.some((f) => sameName(f.name, name))) return no(409, 'folder_exists', 'A folder with this name already exists');
  const { data: f, error } = await sb.from('folders').insert({ user_id: userId, name }).select('id, user_id, name, created_at').single();
  if (error) throw error;
  return { ok: true, data: { folder: { id: f.id, userId: f.user_id, name: f.name, createdAt: f.created_at, count: 0 } } };
}

export async function renameFolder(userId: string, id: string, name: string): Promise<R<{ folder: Folder }>> {
  if (!UUID.test(id)) return no(404, 'not_found');
  const sb = createServiceClient();
  const { data: mine } = await sb.from('folders').select('id, name').eq('user_id', userId);
  if (!mine?.some((f) => f.id === id)) return no(404, 'not_found');
  if (mine.some((f) => f.id !== id && sameName(f.name, name))) return no(409, 'folder_exists', 'A folder with this name already exists');
  const { data: f, error } = await sb.from('folders').update({ name }).eq('id', id).eq('user_id', userId).select('id, user_id, name, created_at').single();
  if (error) throw error;
  return { ok: true, data: { folder: { id: f.id, userId: f.user_id, name: f.name, createdAt: f.created_at } } };
}

/** Files inside are kept and become unfiled (folder_id → null by the foreign key). */
export async function deleteFolder(userId: string, id: string): Promise<R<{ ok: true; moved: number }>> {
  if (!UUID.test(id)) return no(404, 'not_found');
  const sb = createServiceClient();
  const { data: f } = await sb.from('folders').select('id').eq('id', id).eq('user_id', userId).maybeSingle();
  if (!f) return no(404, 'not_found');
  const { count } = await sb.from('assets').select('id', { count: 'exact', head: true }).eq('folder_id', id).eq('user_id', userId);
  const { error } = await sb.from('folders').delete().eq('id', id).eq('user_id', userId);
  if (error) throw error;
  return { ok: true, data: { ok: true, moved: count ?? 0 } };
}
