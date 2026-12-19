/**
 * VINOM AI — which library file a generation input points at (pure; unit-tested).
 *
 * Studios send `asset:<id>`. Older screens and "use this result" links may still send the file's own signed
 * link from our Supabase Storage; that is accepted too, but only for the private buckets we serve and only
 * when the file sits in the caller's own folder (`<userId>/…`). The caller then looks the file up in the
 * caller's assets and signs a fresh link: the token in the link is never trusted or reused.
 */
export type InputRef = { by: 'id'; id: string } | { by: 'path'; bucket: string; path: string };

const ID = /^[A-Za-z0-9_-]{1,64}$/;

export function parseInputRef(url: string, opts: { supabaseUrl?: string; userId: string; buckets: string[] }): InputRef | null {
  if (url.startsWith('asset:')) {
    const id = url.slice(6);
    return ID.test(id) ? { by: 'id', id } : null;
  }
  if (!opts.supabaseUrl) return null;
  let u: URL, base: URL;
  try {
    u = new URL(url);
    base = new URL(opts.supabaseUrl);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' || u.host !== base.host || u.username || u.password) return null;
  const m = /^\/storage\/v1\/object\/sign\/([a-z0-9_-]+)\/(.+)$/.exec(u.pathname);
  if (!m || !opts.buckets.includes(m[1])) return null;
  let path: string;
  try {
    path = decodeURIComponent(m[2]);
  } catch {
    return null;
  }
  if (path.includes('..') || path.includes('\\') || path.includes('\0')) return null;
  if (!path.startsWith(`${opts.userId}/`)) return null;
  return { by: 'path', bucket: m[1], path };
}
