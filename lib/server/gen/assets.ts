import 'server-only';
import { randomUUID } from 'node:crypto';
import { createServiceClient } from '@/lib/supabase/admin';
import { sniff } from '@/lib/server/media/sniff';
import type { Asset } from '@/lib/types';
import type { Database } from '@/lib/supabase/types';
import { GEN_BUCKET, signPaths, UPLOAD_BUCKET } from './storage';
import { checkMediaSafety, UPLOAD_BLOCKED_MESSAGE, UPLOAD_UNCHECKED_MESSAGE } from './safety';
import { putObject, removeObjects } from '@/lib/server/storage';

/**
 * Files library on Supabase (real mode): the caller's own rows only, private buckets, signed URLs.
 * Uploads are checked by their bytes (magic numbers); the declared type and file name are not trusted.
 */
type AssetRow = Database['public']['Tables']['assets']['Row'];

/**
 * A generated video's poster lives on its generation (outputs[].thumbPath, made by poster.ts): the Library and the
 * media pickers reuse it, so they show a picture instead of a black box. No new file is made here.
 */
async function videoPosters(rows: AssetRow[]): Promise<Map<string, string>> {
  const vids = rows.filter((r) => r.kind === 'video' && r.source !== 'upload' && r.generation_id);
  const out = new Map<string, string>();
  if (!vids.length) return out;
  try {
    const ids = [...new Set(vids.map((r) => r.generation_id as string))];
    const { data } = await createServiceClient().from('generations').select('id, outputs').in('id', ids);
    const byGen = new Map((data ?? []).map((g) => [g.id, (g.outputs as { path?: string; thumbPath?: string }[] | null) ?? []]));
    for (const r of vids) {
      const o = byGen.get(r.generation_id as string)?.find((x) => x?.path === r.storage_path && x.thumbPath);
      if (o?.thumbPath) out.set(r.storage_path, o.thumbPath);
    }
  } catch { /* no poster: the card falls back to the video's first frame */ }
  return out;
}

export async function toAssets(rows: AssetRow[]): Promise<Asset[]> {
  const posters = await videoPosters(rows);
  const up = await signPaths(UPLOAD_BUCKET, rows.filter((r) => r.source === 'upload').map((r) => r.storage_path));
  const gen = await signPaths(GEN_BUCKET, [...rows.filter((r) => r.source !== 'upload').map((r) => r.storage_path), ...posters.values()]);
  return rows.map((r) => {
    const url = (r.source === 'upload' ? up : gen).get(r.storage_path) ?? '';
    return {
      id: r.id,
      userId: r.user_id,
      kind: r.kind as Asset['kind'],
      source: r.source === 'upload' ? 'upload' : 'generation',
      generationId: r.generation_id ?? undefined,
      name: r.name,
      url,
      thumbUrl: r.kind === 'image' ? url : r.kind === 'video' && posters.has(r.storage_path) ? gen.get(posters.get(r.storage_path) as string) : undefined,
      width: r.width ?? undefined,
      height: r.height ?? undefined,
      durationSec: r.duration_sec ?? undefined,
      sizeBytes: r.size_bytes ?? 0,
      folderId: r.folder_id ?? undefined,
      favorite: r.favorite,
      trashedAt: r.trashed_at ?? undefined,
      createdAt: r.created_at,
    };
  });
}

export async function listAssets(userId: string, sp: URLSearchParams) {
  const sb = createServiceClient();
  const cutoff = new Date(Date.now() - 30 * 864e5).toISOString();
  const { data: all, error } = await sb.from('assets').select('*').eq('user_id', userId).or(`trashed_at.is.null,trashed_at.gte.${cutoff}`).order('created_at', { ascending: false }).limit(2000);
  if (error) throw error;
  const mine = all ?? [];
  const live = mine.filter((a) => !a.trashed_at);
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
  let rows = trash ? mine.filter((a) => !!a.trashed_at) : live;
  const kind = sp.get('kind'); if (kind) rows = rows.filter((a) => a.kind === kind);
  const source = sp.get('source'); if (source) rows = rows.filter((a) => a.source === source);
  const folderId = sp.get('folderId'); if (folderId) rows = rows.filter((a) => a.folder_id === folderId);
  if (sp.get('unfiled') === '1') rows = rows.filter((a) => !a.folder_id);
  if (sp.get('favorite') === '1') rows = rows.filter((a) => a.favorite);
  const since = { '7d': 7, '30d': 30, '90d': 90 }[sp.get('since') ?? ''];
  if (since) { const from = Date.now() - since * 864e5; rows = rows.filter((a) => Date.parse(a.created_at) >= from); }
  const q = sp.get('q')?.trim().toLowerCase(); if (q) rows = rows.filter((a) => a.name.toLowerCase().includes(q));
  const sort = sp.get('sort') ?? 'newest';
  if (trash) rows.sort((a, b) => (b.trashed_at ?? '').localeCompare(a.trashed_at ?? ''));
  else if (sort === 'oldest') rows.reverse();
  else if (sort === 'name') rows.sort((a, b) => a.name.localeCompare(b.name));
  else if (sort === 'size') rows.sort((a, b) => (b.size_bytes ?? 0) - (a.size_bytes ?? 0));
  const limit = Math.min(500, Math.max(1, Number(sp.get('limit') ?? 200) || 200));
  return { items: await toAssets(rows.slice(0, limit)), total: rows.length, counts };
}

export const MAX_UPLOAD_BYTES = 6 * 1024 * 1024;

export type UploadResult = { ok: true; asset: Asset } | { ok: false; status: number; code: string; message: string };

/** Store an upload sent as a data URL (the studio's existing upload path, ≤ 6 MB). */
export async function uploadAsset(userId: string, d: { name: string; dataUrl: string; durationSec?: number; folderId?: string }): Promise<UploadResult> {
  const comma = d.dataUrl.indexOf(',');
  if (comma < 0 || !d.dataUrl.slice(0, comma).endsWith(';base64')) return { ok: false, status: 400, code: 'invalid_upload', message: 'Invalid file.' };
  const bytes = new Uint8Array(Buffer.from(d.dataUrl.slice(comma + 1), 'base64'));
  if (!bytes.length || bytes.length > MAX_UPLOAD_BYTES) return { ok: false, status: 413, code: 'file_too_large', message: 'File is larger than 6 MB' };
  const s = sniff(bytes);
  if (!s) return { ok: false, status: 415, code: 'unsupported_file', message: 'This file type is not supported.' };
  const sb = createServiceClient();
  if (d.folderId) {
    const { data: f } = await sb.from('folders').select('id').eq('id', d.folderId).eq('user_id', userId).maybeSingle();
    if (!f) return { ok: false, status: 404, code: 'folder_not_found', message: 'Folder not found.' };
  }
  // AUP 2.8: images (and one frame of a video) are checked before anything is stored. If the check cannot run the file
  // is refused (fail closed): it is never stored, so it can never reach a generation, and nothing is charged.
  if (s.kind === 'image' || s.kind === 'video') {
    const safety = await checkMediaSafety(userId, 'upload', null, s.kind, [bytes]);
    if (safety.blocked) return { ok: false, status: 422, code: 'upload_blocked', message: UPLOAD_BLOCKED_MESSAGE };
    if (!safety.checked && safety.failClosed) return { ok: false, status: 503, code: 'safety_unavailable', message: UPLOAD_UNCHECKED_MESSAGE };
  }
  const path = await putObject(UPLOAD_BUCKET, `${userId}/${randomUUID()}.${s.ext}`, bytes, s.mime); // Supabase, or R2 when on
  const { data: row, error } = await sb
    .from('assets')
    .insert({
      user_id: userId, kind: s.kind, source: 'upload', name: d.name.slice(0, 160), storage_path: path, mime_type: s.mime,
      width: s.width ?? null, height: s.height ?? null, duration_sec: s.kind === 'image' ? null : (d.durationSec ?? null),
      size_bytes: bytes.byteLength, folder_id: d.folderId ?? null,
    })
    .select('*')
    .single();
  if (error) {
    await removeObjects(UPLOAD_BUCKET, [path]);
    throw error;
  }
  const [asset] = await toAssets([row]);
  return { ok: true, asset };
}
