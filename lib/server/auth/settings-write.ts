import 'server-only';
import { randomUUID } from 'node:crypto';
import { createServiceClient } from '@/lib/supabase/admin';
import type { Database, Json } from '@/lib/supabase/types';
import { getPlan } from '@/config/plans';
import { getModel } from '@/lib/catalog/models';
import { sniff } from '@/lib/server/media/sniff';
import { plainPath, putObject, removeObjects, signObject } from '@/lib/server/storage';
import { checkMediaSafety } from '@/lib/server/gen/safety';
import type { PreferencesPatch, ProfileForm } from '@/components/settings/schemas';
import { effectivePlanId, PLAN_COLUMNS } from '@/lib/plan-grant';

/**
 * Settings writes for real accounts (the caller's own profile row only, through the service role with an explicit
 * user_id filter). Role, status and other admin-owned columns are never written here.
 *  - profile: display name, @username (unique), bio, links, public toggle, avatar (private bucket, checked by bytes)
 *  - preferences: locale column + profiles.preferences (top level = Preferences, `.settings` = settings-only extras)
 */
type ProfileRow = Database['public']['Tables']['profiles']['Row'];
type Fail = { ok: false; status: number; code: string; message: string };
const no = (status: number, code: string, message = code): Fail => ({ ok: false, status, code, message });
const AVATARS = 'avatars';
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

async function loadProfile(userId: string) {
  const { data } = await createServiceClient().from('profiles').select('*').eq('user_id', userId).maybeSingle();
  return data;
}

export async function usernameTaken(userId: string, username: string) {
  const { data } = await createServiceClient().from('profiles').select('user_id').eq('username', username).neq('user_id', userId).maybeSingle();
  return !!data;
}

export async function updateRealProfile(userId: string, d: Partial<ProfileForm> & { avatar?: string | null }): Promise<{ ok: true; row: ProfileRow } | Fail> {
  const sb = createServiceClient();
  const cur = await loadProfile(userId);
  if (!cur) return no(404, 'not_found');
  const patch: Database['public']['Tables']['profiles']['Update'] = {};
  if (d.username !== undefined && d.username !== cur.username) {
    if (await usernameTaken(userId, d.username)) return no(409, 'username_taken', 'usernameTaken');
    patch.username = d.username;
  }
  if (d.displayName !== undefined) patch.display_name = d.displayName;
  if (d.bio !== undefined) patch.bio = d.bio;
  if (d.links !== undefined) patch.links = d.links as unknown as NonNullable<Json>;
  if (d.publicProfile !== undefined) patch.is_public = d.publicProfile;
  let oldAvatar: string | null = null;
  if (d.avatar !== undefined) {
    oldAvatar = cur.avatar_path;
    if (d.avatar === null) patch.avatar_path = null;
    else {
      const bytes = new Uint8Array(Buffer.from(d.avatar.slice(d.avatar.indexOf(',') + 1), 'base64'));
      const s = sniff(bytes);
      if (!s || s.kind !== 'image' || !['png', 'jpg', 'webp'].includes(s.ext)) return no(415, 'avatarType', 'avatarType');
      // public profile picture: the same AUP 2.8 image check as library uploads (fail closed)
      const safety = await checkMediaSafety(userId, 'avatar', null, 'image', [bytes]);
      if (safety.blocked) return no(422, 'avatarBlocked', 'avatarBlocked');
      if (!safety.checked && safety.failClosed) return no(503, 'safetyUnavailable', 'safetyUnavailable');
      patch.avatar_path = await putObject(AVATARS, `${userId}/${randomUUID()}.${s.ext}`, bytes, s.mime); // Supabase, or R2 when on
    }
  }
  if (!Object.keys(patch).length) return { ok: true, row: cur };
  const { data: row, error } = await sb.from('profiles').update(patch).eq('user_id', userId).select('*').single();
  if (error) {
    if (patch.avatar_path) await removeObjects(AVATARS, [patch.avatar_path]);
    if (error.code === '23505') return no(409, 'username_taken', 'usernameTaken');
    throw error;
  }
  if (oldAvatar && oldAvatar !== row.avatar_path && plainPath(oldAvatar).startsWith(`${userId}/`)) await removeObjects(AVATARS, [oldAvatar]);
  return { ok: true, row };
}

export async function avatarUrl(row: Pick<ProfileRow, 'avatar_path'>) {
  if (!row.avatar_path) return null;
  return signObject(AVATARS, row.avatar_path, 24 * 3600);
}

const SETTINGS_KEYS = ['region', 'dateFormat', 'numberFormat', 'lowCreditAlert'] as const;

export async function updateRealPreferences(userId: string, d: PreferencesPatch): Promise<{ ok: true; row: ProfileRow } | Fail> {
  const sb = createServiceClient();
  const cur = await loadProfile(userId);
  if (!cur) return no(404, 'not_found');
  const prefs = { ...obj(cur.preferences) };
  const settings = { ...obj(prefs.settings) };
  for (const k of ['theme', 'reduceMotion', 'timeZone', 'currency', 'lowCreditThreshold', 'experience'] as const) if (d[k] !== undefined) prefs[k] = d[k];
  for (const k of SETTINGS_KEYS) if (d[k] !== undefined) settings[k] = d[k];
  if (d.notifications) prefs.notifications = { ...obj(prefs.notifications), ...d.notifications };
  if (d.defaults) {
    const { imageResolution, resultsCount, ...rest } = d.defaults;
    const img = getModel(rest.imageModel), vid = getModel(rest.videoModel);
    if (!img || img.kind !== 'image' || !vid || vid.kind !== 'video') return no(400, 'invalid', 'model');
    const { data: sub } = await sb.from('subscriptions').select(PLAN_COLUMNS).eq('user_id', userId).maybeSingle();
    const plan = getPlan(effectivePlanId(sub));
    if (plan.maxResolution !== '4K' && (rest.resolution === '4K' || imageResolution === '4K')) return no(403, 'resolution_locked', 'resolutionLocked');
    // the Free plan always carries the watermark: the server decides, not the client
    prefs.defaults = { ...obj(prefs.defaults), ...rest, watermark: plan.watermark ? true : rest.watermark };
    settings.imageResolution = imageResolution;
    settings.resultsCount = resultsCount;
  }
  prefs.settings = settings;
  const patch: Database['public']['Tables']['profiles']['Update'] = { preferences: prefs as NonNullable<Json> };
  if (d.locale) patch.locale = d.locale;
  const { data: row, error } = await sb.from('profiles').update(patch).eq('user_id', userId).select('*').single();
  if (error) throw error;
  return { ok: true, row };
}

/** Settings-only extras that live in profiles.preferences.settings (privacy toggles etc.). */
export async function updateRealSettings(userId: string, patch: Record<string, unknown>): Promise<{ ok: true; row: ProfileRow } | Fail> {
  const sb = createServiceClient();
  const cur = await loadProfile(userId);
  if (!cur) return no(404, 'not_found');
  const prefs = { ...obj(cur.preferences) };
  prefs.settings = { ...obj(prefs.settings), ...patch };
  const { data: row, error } = await sb.from('profiles').update({ preferences: prefs as NonNullable<Json> }).eq('user_id', userId).select('*').single();
  if (error) throw error;
  return { ok: true, row };
}
