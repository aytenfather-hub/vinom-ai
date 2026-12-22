import 'server-only';
import { createHash } from 'node:crypto';
import { createServiceClient } from '@/lib/supabase/admin';
import { r2 } from './r2';

/**
 * One storage layer for user files, two places they can live:
 *  - Supabase Storage (the default, and where every file made before R2 stays),
 *  - Cloudflare R2, for NEW files only when STORAGE_DRIVER=r2 and every R2 setting is present.
 * A file stored in R2 is recorded with the prefix `r2:` (e.g. `r2:{user}/{gen}/0.png`), so every read, signed link
 * and delete goes to the right place on its own — old rows need no change. If R2 is not configured, or an R2 write
 * fails, the file goes to Supabase exactly as before (the feature switches itself off quietly).
 */
export const R2_PREFIX = 'r2:';
export const isR2Path = (p: string) => p.startsWith(R2_PREFIX);
/** The path inside the bucket, wherever the file lives (for ownership checks: `{user}/…`). */
export const plainPath = (p: string) => (isR2Path(p) ? p.slice(R2_PREFIX.length) : p);
const r2Key = (bucket: string, stored: string) => `${bucket}/${stored.slice(R2_PREFIX.length)}`;

export type StorageDriverName = 'supabase' | 'r2';
/** Where new files go right now. */
export function writeDriver(): StorageDriverName {
  return process.env.STORAGE_DRIVER === 'r2' && r2() ? 'r2' : 'supabase';
}

export const sha256Hex = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');

/** Stores a new file; returns the path to record (with `r2:` when it went to R2). */
export async function putObject(bucket: string, path: string, bytes: Uint8Array, contentType: string, opts: { upsert?: boolean } = {}): Promise<string> {
  const client = writeDriver() === 'r2' ? r2() : null;
  if (client) {
    try {
      await client.put(`${bucket}/${path}`, bytes, contentType, { sha256: sha256Hex(bytes) });
      return R2_PREFIX + path;
    } catch (e) {
      console.warn('[storage] r2 write failed, kept in supabase:', e instanceof Error ? e.message : e);
    }
  }
  const { error } = await createServiceClient().storage.from(bucket).upload(path, bytes, { contentType, upsert: opts.upsert ?? false });
  if (error) throw new Error(`storage_upload: ${error.message}`);
  return path;
}

/** The file's bytes, or null when it is missing. */
export async function getObject(bucket: string, stored: string): Promise<Uint8Array | null> {
  if (isR2Path(stored)) {
    const client = r2();
    return client ? client.get(r2Key(bucket, stored)) : null;
  }
  const { data } = await createServiceClient().storage.from(bucket).download(stored);
  return data ? new Uint8Array(await data.arrayBuffer()) : null;
}

/** A short-lived signed link, or null. */
export async function signObject(bucket: string, stored: string, ttlSec = 3600): Promise<string | null> {
  return (await signObjects(bucket, [stored], ttlSec)).get(stored) ?? null;
}

/** Signed links for many files in one go (missing ones are left out). Keys of the map are the stored paths. */
export async function signObjects(bucket: string, paths: string[], ttlSec = 3600): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const uniq = [...new Set(paths.filter(Boolean))];
  const inR2 = uniq.filter(isR2Path);
  const inSb = uniq.filter((p) => !isR2Path(p));
  if (inSb.length) {
    const { data } = await createServiceClient().storage.from(bucket).createSignedUrls(inSb, ttlSec);
    for (const r of data ?? []) if (r.path && r.signedUrl) out.set(r.path, r.signedUrl);
  }
  const client = inR2.length ? r2() : null;
  if (client) for (const p of inR2) out.set(p, await client.sign(r2Key(bucket, p), ttlSec));
  return out;
}

/** Deletes files wherever they are (missing ones are ignored). */
export async function removeObjects(bucket: string, paths: string[]): Promise<void> {
  const inR2 = paths.filter(isR2Path);
  const inSb = paths.filter((p) => !isR2Path(p));
  for (let i = 0; i < inSb.length; i += 100) {
    const { error } = await createServiceClient().storage.from(bucket).remove(inSb.slice(i, i + 100));
    if (error) throw error;
  }
  const client = inR2.length ? r2() : null;
  if (client) await client.remove(inR2.map((p) => r2Key(bucket, p)));
}

/** Every R2 file of one user in a bucket, as stored paths (account deletion). Empty while R2 is off. */
export async function listR2UserObjects(bucket: string, userId: string): Promise<string[]> {
  const client = r2();
  if (!client) return [];
  const keys = await client.list(`${bucket}/${userId}/`);
  return keys.map((k) => R2_PREFIX + k.slice(bucket.length + 1));
}
