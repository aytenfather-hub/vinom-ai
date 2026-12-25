/**
 * Which storage links the editor's same-site media route may fetch (pure, shared by the route and tests).
 * Only our own storage, and only signed links: a signed link is already the key to that one file, so passing
 * it through our server gives nobody access they did not have.
 */
export interface MediaHosts { r2: string[]; r2Public: string | null; supabase: string | null }

export function mediaHostsFrom(env: Record<string, string | undefined>): MediaHosts {
  const r2: string[] = [];
  let r2Public: string | null = null;
  const host = (u: string | undefined) => {
    if (!u) return null;
    try { return new URL(/^https?:\/\//.test(u.trim()) ? u.trim() : `https://${u.trim()}`).host.toLowerCase(); } catch { return null; }
  };
  if (env.R2_ACCOUNT_ID) r2.push(`${env.R2_ACCOUNT_ID.trim().toLowerCase()}.r2.cloudflarestorage.com`);
  const ep = host(env.R2_ENDPOINT);
  if (ep && !r2.includes(ep)) r2.push(ep);
  r2Public = host(env.R2_PUBLIC_URL);
  return { r2, r2Public, supabase: host(env.NEXT_PUBLIC_SUPABASE_URL) };
}

/** null = refused (wrong host, not https, not signed, has credentials). */
export function allowedMediaUrl(raw: string, hosts: MediaHosts): URL | null {
  let u: URL;
  try { u = new URL(raw); } catch { return null; }
  if (u.protocol !== 'https:' || u.username || u.password || u.port) return null;
  const h = u.host.toLowerCase();
  // the private bucket endpoint: signed links only
  if (hosts.r2.includes(h)) return u.searchParams.has('X-Amz-Signature') ? u : null;
  // the public bucket address (already open to anyone)
  if (hosts.r2Public && h === hosts.r2Public) return u;
  if (hosts.supabase && h === hosts.supabase) {
    return /^\/storage\/v1\/object\/(sign|public)\//.test(u.pathname) ? u : null;
  }
  return null;
}

/** Browser side: the link the editor should load (same-site route for our cross-site storage links). */
export function editorMediaUrl(url: string | undefined | null, on: boolean, origin?: string): string {
  if (!url || !on) return url ?? '';
  let u: URL;
  try { u = new URL(url, origin ?? 'http://local.invalid'); } catch { return url; }
  const here = origin ?? (typeof location !== 'undefined' ? location.origin : '');
  if (!/^https:$/.test(u.protocol) || u.origin === here) return url;
  if (!/\.r2\.cloudflarestorage\.com$|\.r2\.dev$/.test(u.host) && !/\/storage\/v1\/object\//.test(u.pathname)) return url;
  return `/api/editor/media?u=${encodeURIComponent(url)}`;
}
