import 'server-only';
import { z } from 'zod';
import { createServiceClient } from '@/lib/supabase/admin';
import { characterLimit, nextCharacterPlan } from '@/config/plans';
import { PLAN_COLUMNS, effectivePlanId } from '@/lib/plan-grant';
import type { Character, CharacterImage } from '@/lib/types';
import { GEN_BUCKET, signPaths, UPLOAD_BUCKET } from './storage';
import { HANDLE_RE, MENTION_RE } from '@/lib/characters/prompt';

/**
 * Characters on Supabase (real mode). A character is a named set of the owner's own library photos.
 * There is no training job: saving costs nothing, and each image made with @handle is priced as the
 * model it runs on (server price table). Every query is scoped to the caller's user id.
 */

const RESERVED = new Set(['me', 'all', 'admin', 'vinom', 'everyone', 'here']);
export const REAL_MIN_PHOTOS = 3;
export const REAL_MAX_PHOTOS = 10;

export const createRealBody = z.object({
  name: z.string().trim().min(2).max(40),
  handle: z.string().trim().toLowerCase(),
  description: z.string().trim().max(400).default(''),
  assetIds: z.array(z.string().uuid()).min(REAL_MIN_PHOTOS).max(REAL_MAX_PHOTOS),
  consent: z.literal(true),
});

type Fail = { ok: false; status: number; code: string; message: string; extra?: Record<string, unknown> };
type R<T> = { ok: true; data: T } | Fail;
const fail = (status: number, code: string, message: string, extra?: Record<string, unknown>): Fail => ({ ok: false, status, code, message, extra });

type CharRow = { id: string; user_id: string; name: string; handle: string; description: string | null; status: string; consent_at: string; created_at: string };
type ImgRow = { id: string; character_id: string; asset_id: string | null; created_at: string };

async function assetUrls(assetIds: string[], userId: string) {
  if (!assetIds.length) return new Map<string, string>();
  const { data } = await createServiceClient().from('assets').select('id, source, storage_path').in('id', assetIds).eq('user_id', userId);
  const rows = data ?? [];
  const up = await signPaths(UPLOAD_BUCKET, rows.filter((r) => r.source === 'upload').map((r) => r.storage_path));
  const gen = await signPaths(GEN_BUCKET, rows.filter((r) => r.source !== 'upload').map((r) => r.storage_path));
  return new Map(rows.map((r) => [r.id, (r.source === 'upload' ? up : gen).get(r.storage_path) ?? '']));
}

async function imagesOf(userId: string, ids: string[]) {
  if (!ids.length) return [] as ImgRow[];
  const { data } = await createServiceClient().from('character_images').select('id, character_id, asset_id, created_at').in('character_id', ids).eq('user_id', userId).order('created_at');
  return (data ?? []) as ImgRow[];
}

function toCharacter(r: CharRow, imgs: ImgRow[], urls: Map<string, string>): Character {
  const mine = imgs.filter((i) => i.character_id === r.id && i.asset_id);
  return {
    id: r.id, userId: r.user_id, name: r.name, handle: r.handle, description: r.description ?? '',
    status: r.status === 'failed' ? 'failed' : 'ready', trainingProgress: 100,
    coverUrl: urls.get(mine[0]?.asset_id ?? '') ?? '', imageCount: mine.length, consentAt: r.consent_at, createdAt: r.created_at,
  };
}

export async function listRealCharacters(userId: string): Promise<Character[]> {
  const { data } = await createServiceClient().from('characters').select('id, user_id, name, handle, description, status, consent_at, created_at').eq('user_id', userId).order('created_at', { ascending: false });
  const rows = (data ?? []) as CharRow[];
  const imgs = await imagesOf(userId, rows.map((r) => r.id));
  const covers = rows.map((r) => imgs.find((i) => i.character_id === r.id && i.asset_id)?.asset_id).filter(Boolean) as string[];
  const urls = await assetUrls(covers, userId);
  return rows.map((r) => toCharacter(r, imgs, urls));
}

export async function getRealCharacter(userId: string, id: string): Promise<R<{ character: Character; images: CharacterImage[]; training: null }>> {
  if (!z.string().uuid().safeParse(id).success) return fail(404, 'not_found', 'Not found');
  const { data } = await createServiceClient().from('characters').select('id, user_id, name, handle, description, status, consent_at, created_at').eq('id', id).eq('user_id', userId).maybeSingle();
  if (!data) return fail(404, 'not_found', 'Not found');
  const imgs = await imagesOf(userId, [id]);
  const urls = await assetUrls(imgs.flatMap((i) => (i.asset_id ? [i.asset_id] : [])), userId);
  const character = toCharacter(data as CharRow, imgs, urls);
  const images = imgs.filter((i) => i.asset_id).map((i) => ({ id: i.id, characterId: id, url: urls.get(i.asset_id!) ?? '' }));
  return { ok: true, data: { character, images, training: null } };
}

export async function checkRealHandle(userId: string, raw: string, exceptId?: string): Promise<{ available: boolean; reason?: 'invalid' | 'taken' | 'reserved' }> {
  const handle = raw.trim().toLowerCase().replace(/^@/, '');
  if (!HANDLE_RE.test(handle)) return { available: false, reason: 'invalid' };
  if (RESERVED.has(handle)) return { available: false, reason: 'reserved' };
  let q = createServiceClient().from('characters').select('id').eq('user_id', userId).eq('handle', handle);
  if (exceptId && z.string().uuid().safeParse(exceptId).success) q = q.neq('id', exceptId);
  const { data } = await q.limit(1);
  return data?.length ? { available: false, reason: 'taken' } : { available: true };
}

/** The caller's saved characters against their plan's limit (config/plans.ts CHARACTER_LIMITS). */
export async function realCharacterLimit(userId: string): Promise<{ used: number; limit: number; planId: string }> {
  const sb = createServiceClient();
  const [sub, cnt] = await Promise.all([
    sb.from('subscriptions').select(PLAN_COLUMNS).eq('user_id', userId).maybeSingle(),
    sb.from('characters').select('id', { count: 'exact', head: true }).eq('user_id', userId),
  ]);
  const planId = effectivePlanId(sub.data);
  return { used: cnt.count ?? 0, limit: characterLimit(planId), planId };
}

/** 403 character_limit: the plan's limit is reached. Says which plan saves more, so the page can offer it. */
export function limitFail(lim: { used: number; limit: number; planId: string }): Fail {
  const next = nextCharacterPlan(lim.planId);
  const msg = lim.limit === 0
    ? 'Saved characters are on paid plans, from Basic.'
    : `You reached your plan's limit of ${lim.limit} saved character${lim.limit === 1 ? '' : 's'}.`;
  return fail(403, 'character_limit', msg, { limit: lim.limit, used: lim.used, plan: lim.planId, nextPlan: next?.plan ?? null, nextLimit: next?.limit ?? null });
}

export async function createRealCharacter(userId: string, raw: unknown): Promise<R<{ character: Character }>> {
  if ((raw as { consent?: unknown } | null)?.consent !== true) return fail(400, 'consent_required', 'You must confirm you have the rights to this likeness.');
  const parsed = createRealBody.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return fail(400, issue?.path[0] === 'assetIds' ? 'invalid_images' : 'invalid_body', issue ? `${issue.path.join('.')}: ${issue.message}` : 'Invalid body');
  }
  const b = parsed.data;
  const handle = b.handle.replace(/^@/, '');
  const hc = await checkRealHandle(userId, handle);
  if (!hc.available) return fail(hc.reason === 'taken' ? 409 : 400, `handle_${hc.reason}`, 'This handle is not available.');
  const ids = [...new Set(b.assetIds)];
  const sb = createServiceClient();
  const { data: assets } = await sb.from('assets').select('id, kind, storage_path, trashed_at').in('id', ids).eq('user_id', userId);
  const ok = (assets ?? []).filter((a) => a.kind === 'image' && !a.trashed_at);
  if (ok.length !== ids.length) return fail(400, 'invalid_images', 'Use your own photos from your library.');
  const lim = await realCharacterLimit(userId);
  if (lim.used >= lim.limit) return limitFail(lim);
  const { data: ch, error } = await sb.from('characters')
    .insert({ user_id: userId, name: b.name, handle, description: b.description, status: 'ready', consent_at: new Date().toISOString() })
    .select('id, user_id, name, handle, description, status, consent_at, created_at').single();
  if (error || !ch) {
    if (error?.code === '23505') return fail(409, 'handle_taken', 'This handle is not available.');
    throw error ?? new Error('character insert failed');
  }
  const byId = new Map(ok.map((a) => [a.id, a]));
  const { error: imgErr } = await sb.from('character_images').insert(ids.map((aid) => ({ character_id: ch.id, user_id: userId, asset_id: aid, storage_path: byId.get(aid)!.storage_path })));
  if (imgErr) {
    await sb.from('characters').delete().eq('id', ch.id).eq('user_id', userId);
    throw imgErr;
  }
  const got = await getRealCharacter(userId, ch.id);
  if (!got.ok) throw new Error('character vanished');
  return { ok: true, data: { character: got.data.character } };
}

export async function patchRealCharacter(userId: string, id: string, b: { name?: string; handle?: string; description?: string }): Promise<R<{ character: Character }>> {
  const cur = await getRealCharacter(userId, id);
  if (!cur.ok) return cur;
  const patch: { name?: string; handle?: string; description?: string } = {};
  if (b.handle !== undefined) {
    const h = b.handle.replace(/^@/, '');
    if (h !== cur.data.character.handle) {
      const hc = await checkRealHandle(userId, h, id);
      if (!hc.available) return fail(hc.reason === 'taken' ? 409 : 400, `handle_${hc.reason}`, 'This handle is not available.');
      patch.handle = h;
    }
  }
  if (b.name !== undefined) patch.name = b.name;
  if (b.description !== undefined) patch.description = b.description;
  if (Object.keys(patch).length) {
    const { error } = await createServiceClient().from('characters').update(patch).eq('id', id).eq('user_id', userId);
    if (error) throw error;
  }
  const got = await getRealCharacter(userId, id);
  return got.ok ? { ok: true, data: { character: got.data.character } } : got;
}

/** Deletes the character only; its photos stay in the owner's library. */
export async function deleteRealCharacter(userId: string, id: string): Promise<R<{ ok: true }>> {
  if (!z.string().uuid().safeParse(id).success) return fail(404, 'not_found', 'Not found');
  const { data } = await createServiceClient().from('characters').delete().eq('id', id).eq('user_id', userId).select('id');
  return data?.length ? { ok: true, data: { ok: true } } : fail(404, 'not_found', 'Not found');
}

export interface MentionedCharacter { handle: string; name: string; description: string; assetIds: string[] }

/** The caller's own ready characters named with @handle in a prompt, in order of first mention. */
export async function mentionedCharacters(userId: string, prompt: string): Promise<MentionedCharacter[]> {
  const handles = [...new Set([...prompt.matchAll(MENTION_RE)].map((m) => m[1].toLowerCase()))].slice(0, 4);
  if (!handles.length) return [];
  const sb = createServiceClient();
  const { data } = await sb.from('characters').select('id, name, handle, description, status').eq('user_id', userId).in('handle', handles);
  const rows = (data ?? []).filter((r) => r.status === 'ready');
  if (!rows.length) return [];
  const imgs = await imagesOf(userId, rows.map((r) => r.id));
  return handles.flatMap((h) => {
    const r = rows.find((x) => x.handle === h);
    if (!r) return [];
    const assetIds = imgs.filter((i) => i.character_id === r.id && i.asset_id).map((i) => i.asset_id!);
    return assetIds.length ? [{ handle: r.handle, name: r.name, description: r.description ?? '', assetIds }] : [];
  });
}
