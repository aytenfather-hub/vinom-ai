/**
 * Shared by the two R2 copy scripts. Supabase Storage → Cloudflare R2, file by file:
 *   list → (dry run: report only) → download → upload with a sha256 tag → verify (size + sha256 read back from R2).
 * Originals in Supabase are NEVER deleted or changed. Settings come from the environment only:
 *   NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY, R2_ACCOUNT_ID (or R2_ENDPOINT), R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY,
 *   R2_BUCKET, R2_PUBLIC_URL (public check of site files).
 */
import { createHash } from 'node:crypto';
import { AwsClient } from 'aws4fetch';

export const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');
const enc = (p) => p.split('/').map(encodeURIComponent).join('/');

export function readConfig(env = process.env) {
  const missing = [];
  const need = (k) => { if (!env[k]) missing.push(k); return env[k]; };
  const sbUrl = need('NEXT_PUBLIC_SUPABASE_URL');
  const sbKey = need('SUPABASE_SECRET_KEY');
  if (!env.R2_ACCOUNT_ID && !env.R2_ENDPOINT) missing.push('R2_ACCOUNT_ID');
  const r2 = { accessKeyId: need('R2_ACCESS_KEY_ID'), secretAccessKey: need('R2_SECRET_ACCESS_KEY'), bucket: need('R2_BUCKET') };
  return {
    missing,
    sb: { url: (sbUrl ?? '').replace(/\/+$/, ''), key: sbKey },
    r2: { ...r2, endpoint: (env.R2_ENDPOINT || `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`).replace(/\/+$/, ''), publicUrl: (env.R2_PUBLIC_URL ?? '').replace(/\/+$/, '') || null },
  };
}

/** Supabase Storage (service key). */
export function supabaseStorage({ url, key }) {
  const h = { apikey: key, authorization: `Bearer ${key}` };
  return {
    /** every file under a prefix: { path, size } (Storage lists one folder level at a time) */
    async list(bucket, prefix = '', depth = 0) {
      if (depth > 8) return [];
      const out = [];
      for (let offset = 0; ; offset += 1000) {
        const res = await fetch(`${url}/storage/v1/object/list/${bucket}`, { method: 'POST', headers: { ...h, 'content-type': 'application/json' }, body: JSON.stringify({ prefix, limit: 1000, offset, sortBy: { column: 'name', order: 'asc' } }) });
        if (!res.ok) throw new Error(`supabase list ${bucket}/${prefix}: ${res.status}`);
        const items = await res.json();
        for (const it of items) {
          const path = prefix ? `${prefix}/${it.name}` : it.name;
          if (it.id) out.push({ path, size: Number(it.metadata?.size ?? 0), mime: it.metadata?.mimetype ?? null });
          else out.push(...(await this.list(bucket, path, depth + 1)));
        }
        if (items.length < 1000) break;
      }
      return out;
    },
    async get(bucket, path) {
      const res = await fetch(`${url}/storage/v1/object/${bucket}/${enc(path)}`, { headers: h });
      if (!res.ok) throw new Error(`supabase get ${bucket}/${path}: ${res.status}`);
      return { body: Buffer.from(await res.arrayBuffer()), type: res.headers.get('content-type') ?? 'application/octet-stream' };
    },
  };
}

/** R2 over its S3 API. */
export function r2Storage({ endpoint, bucket, accessKeyId, secretAccessKey }) {
  const aws = new AwsClient({ accessKeyId, secretAccessKey, service: 's3', region: 'auto', retries: 3 });
  const u = (key) => `${endpoint}/${bucket}/${enc(key)}`;
  return {
    async head(key) {
      const res = await aws.fetch(u(key), { method: 'HEAD' });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`r2 head ${key}: ${res.status}`);
      return { size: Number(res.headers.get('content-length') ?? 0), sha256: res.headers.get('x-amz-meta-sha256') };
    },
    async put(key, body, type, hash) {
      const res = await aws.fetch(u(key), { method: 'PUT', body, headers: { 'content-type': type, 'x-amz-meta-sha256': hash, 'cache-control': 'public, max-age=31536000, immutable' } });
      if (!res.ok) throw new Error(`r2 put ${key}: ${res.status}`);
    },
  };
}

/**
 * Copies one Supabase bucket into R2 under `{bucket}/…`. Returns a report row per file.
 *  apply=false: nothing is written; each file is reported as would-copy / already-there.
 *  A file already in R2 with the same size + sha256 is skipped (safe to run again).
 *  verifyPublic(key, hash): optional extra check through the public URL (site files).
 */
export async function copyBucket({ sb, r2, bucket, prefix = '', apply = false, verifyPublic = null, log = () => {} }) {
  const files = await sb.list(bucket, prefix);
  const rows = [];
  for (const f of files) {
    const key = `${bucket}/${f.path}`;
    const row = { bucket, path: f.path, key, size: f.size, status: '', note: '' };
    try {
      const there = await r2.head(key);
      if (!apply) {
        row.status = there && there.size === f.size ? 'already-there' : 'would-copy';
      } else {
        const { body, type } = await sb.get(bucket, f.path);
        const hash = sha256(body);
        row.sha256 = hash;
        row.size = body.length;
        if (there && there.size === body.length && there.sha256 === hash) row.status = 'skipped-same';
        else {
          await r2.put(key, body, f.mime ?? type, hash);
          const check = await r2.head(key);
          if (!check || check.size !== body.length || check.sha256 !== hash) { row.status = 'mismatch'; row.note = `r2 has ${check?.size ?? 'nothing'} / ${check?.sha256 ?? '-'}`; }
          else row.status = 'copied';
        }
        if (verifyPublic && (row.status === 'copied' || row.status === 'skipped-same')) {
          const ok = await verifyPublic(key, hash);
          if (!ok) { row.status = 'public-mismatch'; row.note = 'public URL served different bytes'; }
        }
      }
    } catch (e) {
      row.status = 'error';
      row.note = e instanceof Error ? e.message : String(e);
    }
    log(row);
    rows.push(row);
  }
  return rows;
}

export function summarize(rows) {
  const by = {};
  let bytes = 0;
  for (const r of rows) { by[r.status] = (by[r.status] ?? 0) + 1; bytes += r.size || 0; }
  return { files: rows.length, bytes, byStatus: by, ok: rows.every((r) => !['error', 'mismatch', 'public-mismatch'].includes(r.status)) };
}

export const publicVerifier = (publicUrl) => async (key, hash) => {
  const res = await fetch(`${publicUrl}/${enc(key)}`);
  return res.ok && sha256(Buffer.from(await res.arrayBuffer())) === hash;
};

export function parseArgs(argv) {
  const a = { apply: false, prefix: '', out: null, switchDb: false, verifyPublic: false };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    if (k === '--apply') a.apply = true;
    else if (k === '--switch-db') a.switchDb = true;
    else if (k === '--verify-public') a.verifyPublic = true;
    else if (k === '--prefix') a.prefix = argv[++i] ?? '';
    else if (k === '--out') a.out = argv[++i] ?? null;
  }
  return a;
}
