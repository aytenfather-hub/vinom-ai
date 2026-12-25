import { replaceEqualDeep } from '@tanstack/react-query';

/**
 * Keep signed file links stable between refetches.
 *
 * The server signs private files on every read (Supabase `/storage/v1/object/sign/...?token=<JWT>`, and R2
 * `...?X-Amz-Date=…&X-Amz-Expires=…&X-Amz-Signature=…` since videos moved to R2 — missed until Dec 2026),
 * so each poll during a generation returned new links for every old result: every <img>/<video>
 * got a new src, reloaded, and flashed empty. This keeps the link a query already has for the same
 * file while it is still valid for a while (MARGIN_MS), then structural sharing keeps unchanged
 * objects identical, so cards that did not change do not re-render at all.
 */
const MARGIN_MS = 10 * 60_000;
const SIGN = '/storage/v1/object/sign/';

/** R2 (S3-style) presigned links: same file, new `X-Amz-*` query on every read. */
const R2_SIGNED = /[?&]X-Amz-Signature=/;

function fileKey(u: string): string | null {
  if (!u.includes(SIGN) && !R2_SIGNED.test(u)) return null;
  const q = u.indexOf('?');
  return q === -1 ? u : u.slice(0, q);
}

/** Expiry (ms) from the token's JWT `exp`; 0 when unknown. */
export function signedExpiry(u: string): number {
  // R2 / S3: X-Amz-Date (YYYYMMDDTHHMMSSZ) + X-Amz-Expires (seconds)
  const d = /[?&]X-Amz-Date=(\d{8}T\d{6}Z)/.exec(u);
  const ex = /[?&]X-Amz-Expires=(\d+)/.exec(u);
  if (d && ex) {
    const t = d[1];
    const ms = Date.UTC(+t.slice(0, 4), +t.slice(4, 6) - 1, +t.slice(6, 8), +t.slice(9, 11), +t.slice(11, 13), +t.slice(13, 15));
    return Number.isFinite(ms) ? ms + Number(ex[1]) * 1000 : 0;
  }
  const m = /[?&]token=([^&#]+)/.exec(u);
  if (!m) return 0;
  const part = m[1].split('.')[1];
  if (!part) return 0;
  try {
    const b64 = part.replace(/-/g, '+').replace(/_/g, '/');
    const json = typeof atob === 'function' ? atob(b64 + '==='.slice((b64.length + 3) % 4)) : Buffer.from(b64, 'base64').toString('utf8');
    const exp = Number(JSON.parse(json).exp);
    return Number.isFinite(exp) ? exp * 1000 : 0;
  } catch {
    return 0;
  }
}

function collect(v: unknown, out: Map<string, string>, depth = 0) {
  if (depth > 8 || v == null) return;
  if (typeof v === 'string') {
    const k = fileKey(v);
    if (k && !out.has(k)) out.set(k, v);
  } else if (Array.isArray(v)) for (const x of v) collect(x, out, depth + 1);
  else if (typeof v === 'object') for (const x of Object.values(v as Record<string, unknown>)) collect(x, out, depth + 1);
}

function swap(v: unknown, prev: Map<string, string>, now: number, depth = 0): unknown {
  if (depth > 8 || v == null) return v;
  if (typeof v === 'string') {
    const k = fileKey(v);
    if (!k) return v;
    const old = prev.get(k);
    return old && old !== v && signedExpiry(old) - now > MARGIN_MS ? old : v;
  }
  if (Array.isArray(v)) return v.map((x) => swap(x, prev, now, depth + 1));
  if (typeof v === 'object') {
    const o: Record<string, unknown> = {};
    for (const [key, x] of Object.entries(v as Record<string, unknown>)) o[key] = swap(x, prev, now, depth + 1);
    return o;
  }
  return v;
}

function collectIds(v: unknown, out: Map<string, object>, depth = 0) {
  if (depth > 6 || v == null || typeof v !== 'object') return;
  if (Array.isArray(v)) { for (const x of v) collectIds(x, out, depth + 1); return; }
  const id = (v as { id?: unknown }).id;
  if (typeof id === 'string' && !out.has(id)) out.set(id, v);
  for (const x of Object.values(v as Record<string, unknown>)) collectIds(x, out, depth + 1);
}

/** Lists change order (a new generation is added on top), so share objects by `id`, not by index. */
function shareById(v: unknown, byId: Map<string, object>, depth = 0): unknown {
  if (depth > 6 || v == null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map((x) => shareById(x, byId, depth + 1));
  const id = (v as { id?: unknown }).id;
  const old = typeof id === 'string' ? byId.get(id) : undefined;
  if (old) return replaceEqualDeep(old, v);
  const o: Record<string, unknown> = {};
  for (const [k, x] of Object.entries(v as Record<string, unknown>)) o[k] = shareById(x, byId, depth + 1);
  return o;
}

/** Use as a query's `structuralSharing`: stable signed links, then the usual deep sharing. */
export function stableSignedUrls(oldData: unknown, newData: unknown): unknown {
  if (oldData === undefined || newData === undefined) return newData;
  const prev = new Map<string, string>();
  collect(oldData, prev);
  const patched = prev.size ? swap(newData, prev, Date.now()) : newData;
  const ids = new Map<string, object>();
  collectIds(oldData, ids);
  return replaceEqualDeep(oldData, ids.size ? shareById(patched, ids) : patched);
}
