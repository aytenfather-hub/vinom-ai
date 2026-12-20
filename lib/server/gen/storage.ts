import 'server-only';
import { createServiceClient } from '@/lib/supabase/admin';
import { mp4Info, sniff, type Sniffed } from '@/lib/server/media/sniff';
import { labelAiOutput } from '@/lib/server/media/provenance';
import type { MediaKind } from './types';

/**
 * Provider results → our private `generations` bucket at `{user_id}/{generation_id}/{n}.{ext}`.
 * Provider links expire (Replicate: 1 hour), so every output is copied once, checked by magic bytes,
 * and from then on served only through short-lived signed URLs.
 */
export const GEN_BUCKET = 'generations';
export const UPLOAD_BUCKET = 'uploads';

/** Hosts providers deliver results from. Anything else is refused (no fetching arbitrary URLs). */
const OUTPUT_HOSTS = [
  'replicate.delivery',
  'replicate.com',
  // Replicate's own R2 output bucket (seen on flux-dev, Dec 2026). Pinned to the exact bucket host:
  // any Cloudflare account can open an R2 bucket, so the whole r2.cloudflarestorage.com zone is never trusted.
  'ai-gateway-outputs.0d37909e38d3e99c29fa2cd343ac421a.r2.cloudflarestorage.com',
  'fal.media',
  'fal.run',
  'fal.ai',
  'storage.googleapis.com',
];
export function allowedOutputUrl(u: string) {
  try {
    const url = new URL(u);
    return url.protocol === 'https:' && OUTPUT_HOSTS.some((h) => url.hostname === h || url.hostname.endsWith(`.${h}`));
  } catch {
    return false;
  }
}

const hostOf = (u: string) => { try { return new URL(u).hostname; } catch { return u.slice(0, 24); } };

/** Supabase Free plan: 50 MB per file (bucket limit) — a 10 s 1080p clip is well under it. */
const MAX_BYTES: Record<MediaKind, number> = { image: 40 * 1024 * 1024, video: 50 * 1024 * 1024, audio: 50 * 1024 * 1024 };

/** Inline result (some providers answer fast runs with a base64 data URI): decoded locally, size-capped, still magic-byte checked when stored. */
export function decodeDataUri(url: string, kind: MediaKind): Uint8Array | null {
  const m = /^data:([a-z]+)\/[a-z0-9.+-]+;base64,([A-Za-z0-9+/=\s]+)$/i.exec(url);
  if (!m || m[1].toLowerCase() !== kind) return null;
  if ((m[2].length * 3) / 4 > MAX_BYTES[kind]) throw new Error('output_too_large');
  return new Uint8Array(Buffer.from(m[2], 'base64'));
}

export async function download(url: string, kind: MediaKind): Promise<Uint8Array> {
  if (url.startsWith('data:')) {
    const bytes = decodeDataUri(url, kind);
    if (!bytes) throw new Error('output_data_uri_rejected');
    return bytes;
  }
  if (!allowedOutputUrl(url)) throw new Error(`output_host_not_allowed:${hostOf(url)}`);
  const res = await fetch(url, { signal: AbortSignal.timeout(120_000), cache: 'no-store', redirect: 'follow' });
  if (!res.ok || !res.body) throw new Error(`output_download_${res.status}`);
  if (res.url && !allowedOutputUrl(res.url)) throw new Error('output_redirect_not_allowed');
  const max = MAX_BYTES[kind];
  const declared = Number(res.headers.get('content-length') ?? 0);
  if (declared > max) throw new Error('output_too_large');
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = res.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel();
      throw new Error('output_too_large');
    }
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.byteLength;
  }
  return out;
}

export interface StoredAsset {
  kind: MediaKind;
  path: string;
  mime: string;
  width?: number;
  height?: number;
  durationSec?: number;
  sizeBytes: number;
}

/**
 * Check + upload one file. Throws when the bytes are not the media kind we expect.
 * Every stored result carries the machine-readable AI label (XMP DigitalSourceType / ID3 / RIFF comment), added
 * without re-encoding and keeping the provider's own metadata (lib/server/media/provenance.ts).
 */
export async function storeFile(userId: string, genId: string, index: number, raw: Uint8Array, expect: MediaKind, durationSec?: number): Promise<StoredAsset> {
  const s: Sniffed | null = sniff(raw);
  if (!s || s.kind !== expect) throw new Error(`output_type_mismatch:${s?.mime ?? 'unknown'}`);
  const label = labelAiOutput(raw);
  if (!label.labelled && label.reason?.startsWith('error')) console.warn('[provenance] label skipped', genId, label.format, label.reason);
  const bytes = label.bytes;
  const path = `${userId}/${genId}/${index}.${s.ext}`;
  const { error } = await createServiceClient().storage.from(GEN_BUCKET).upload(path, bytes, { contentType: s.mime, upsert: true });
  if (error) throw new Error(`storage_upload: ${error.message}`);
  const dur = durationSec ?? (s.kind === 'video' ? mp4Info(bytes).durationSec : undefined);
  return { kind: s.kind, path, mime: s.mime, width: s.width, height: s.height, durationSec: dur, sizeBytes: bytes.byteLength };
}

/** Signed URLs for many paths in one call (missing ones are left out). */
export async function signPaths(bucket: string, paths: string[], ttlSec = 3600): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const uniq = [...new Set(paths.filter(Boolean))];
  if (!uniq.length) return out;
  const { data } = await createServiceClient().storage.from(bucket).createSignedUrls(uniq, ttlSec);
  for (const r of data ?? []) if (r.path && r.signedUrl) out.set(r.path, r.signedUrl);
  return out;
}
