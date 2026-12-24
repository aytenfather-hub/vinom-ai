import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes, scryptSync } from 'node:crypto';
import { gunzipSync, gzipSync } from 'node:zlib';

/**
 * The database backup file (pure helpers, no I/O): the SQL a backup holds and the encrypted envelope around it.
 * scripts/db-restore.mjs reads the same format (keep the two in step; tests/unit/db-backup.test.ts checks both).
 *
 *   file  = "VINOMDB1" | u32 header length (big-endian) | header JSON | AES-256-GCM(gzip(SQL)) | 16-byte GCM tag
 *   rows  = JSON pages from backup_rows() (json/jsonb columns as text), loaded with jsonb_to_recordset
 *   key   = scrypt(BACKUP_PASSPHRASE) when that is set, else HKDF-SHA256(SUPABASE_SECRET_KEY): never stored anywhere
 *   SQL   = sections marked "-- @section <name>": prelude (bare Postgres only), schema, data, finish
 */
export const MAGIC = 'VINOMDB1';
export const KEEP = 14;
export const PREFIX = 'backups/db/';
export const KEY_RE = /^backups\/db\/vinom-\d{4}-\d{2}-\d{2}T\d{4}Z-[0-9a-f]{8}\.sql\.gz\.enc$/;

export type CatalogTable = { s: string; t: string; cols: { n: string; g: boolean; i: boolean; ty: string; j: boolean }[]; pk: string[]; rows: number };
export type Catalog = { tables: CatalogTable[]; sequences: { s: string; n: string; last: number | null }[]; server_version: string; at: string };
export type Ddl = { prelude: string; schema: string };
export type Header = {
  v: 1; alg: 'aes-256-gcm'; kdf: 'scrypt' | 'hkdf'; key: 'BACKUP_PASSPHRASE' | 'SUPABASE_SECRET_KEY';
  salt: string; iv: string; created: string; sha256: string; tables: number; rows: number; counts: Record<string, number>;
};

/** Which secret encrypts the backups: a dedicated passphrase when set, else the server's Supabase secret key. */
export function keySource(env: NodeJS.ProcessEnv = process.env): { name: Header['key']; secret: string } | null {
  const pass = env.BACKUP_PASSPHRASE?.trim();
  if (pass && pass.length >= 16) return { name: 'BACKUP_PASSPHRASE', secret: pass };
  const sk = env.SUPABASE_SECRET_KEY?.trim();
  return sk ? { name: 'SUPABASE_SECRET_KEY', secret: sk } : null;
}

function deriveKey(kdf: Header['kdf'], secret: string, salt: Buffer): Buffer {
  return kdf === 'scrypt'
    ? scryptSync(secret, salt, 32, { N: 1 << 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 })
    : Buffer.from(hkdfSync('sha256', secret, salt, 'vinom-db-backup-v1', 32));
}

const q = (id: string) => `"${id.replace(/"/g, '""')}"`;
const rel = (s: string, t: string) => `${q(s)}.${q(t)}`;

/** A dollar-quote tag that does not occur in the text. */
export function dollarTag(text: string): string {
  for (;;) {
    const tag = `$vinom_${randomBytes(6).toString('hex')}$`;
    if (!text.includes(tag)) return tag;
  }
}

/** One INSERT for a page of rows: JSON → the table's row type, generated columns left to Postgres. */
export function insertSql(t: CatalogTable, rows: unknown[]): string {
  // jsonb_to_recordset with the backup's own column list (types as they were); json/jsonb arrive as text, cast back
  const cols = t.cols.filter((c) => !c.g);
  const json = JSON.stringify(rows);
  const tag = dollarTag(json);
  const overriding = t.cols.some((c) => c.i) ? ' overriding system value' : '';
  const names = cols.map((c) => q(c.n)).join(', ');
  const select = cols.map((c) => (c.j ? `${q(c.n)}::${c.ty}` : q(c.n))).join(', ');
  const defs = cols.map((c) => `${q(c.n)} ${c.j ? 'text' : c.ty}`).join(', ');
  const stmt = `insert into ${rel(t.s, t.t)} (${names})${overriding} select ${select} from jsonb_to_recordset(${tag}${json}${tag}::jsonb) as x(${defs}) on conflict do nothing;`;
  if (t.s !== 'cron') return stmt;
  // cron jobs: only where pg_cron is installed (a restore test on a bare Postgres skips them)
  const outer = dollarTag(stmt);
  return `do ${outer} begin ${stmt} exception when others then raise notice 'cron.job skipped: %', sqlerrm; end ${outer};`;
}

/** The whole backup as SQL text. `pages` yields each table's rows page by page, in catalog order. */
export async function buildSql(catalog: Catalog, ddl: Ddl, pages: (t: CatalogTable) => AsyncIterable<unknown[]>) {
  const counts: Record<string, number> = {};
  const parts: string[] = [];
  let rows = 0;
  parts.push(
    `-- VINOM database backup · ${catalog.at} · Postgres ${catalog.server_version} · ${catalog.tables.length} tables`,
    '-- Restore: node scripts/db-restore.mjs <file> --sql restore.sql   (see docs/backup-restore.md)',
    '-- @section prelude', ddl.prelude,
    '-- @section schema', ddl.schema,
    '-- @section data', 'set session_replication_role = replica;',
  );
  for (const t of catalog.tables) {
    let n = 0;
    for await (const page of pages(t)) {
      if (!page.length) continue;
      parts.push(insertSql(t, page));
      n += page.length;
    }
    counts[`${t.s}.${t.t}`] = n;
    rows += n;
  }
  parts.push('-- @section finish', 'set session_replication_role = origin;');
  for (const s of catalog.sequences) {
    if (s.last != null) parts.push(`select pg_catalog.setval('${rel(s.s, s.n).replace(/'/g, "''")}', ${Number(s.last)}, true);`);
  }
  parts.push('-- @end');
  return { sql: parts.join('\n') + '\n', counts, rows };
}

export function encryptBackup(sql: string, meta: { created: string; counts: Record<string, number>; rows: number }, env: NodeJS.ProcessEnv = process.env) {
  const src = keySource(env);
  if (!src) throw new Error('no_backup_key');
  const gz = gzipSync(Buffer.from(sql, 'utf8'), { level: 9 });
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const kdf: Header['kdf'] = src.name === 'BACKUP_PASSPHRASE' ? 'scrypt' : 'hkdf';
  const header: Header = {
    v: 1, alg: 'aes-256-gcm', kdf, key: src.name, salt: salt.toString('base64'), iv: iv.toString('base64'), created: meta.created,
    sha256: createHash('sha256').update(gz).digest('hex'), tables: Object.keys(meta.counts).length, rows: meta.rows, counts: meta.counts,
  };
  const head = Buffer.from(JSON.stringify(header), 'utf8');
  const len = Buffer.alloc(4); len.writeUInt32BE(head.length);
  const prefix = Buffer.concat([Buffer.from(MAGIC, 'ascii'), len, head]);
  const cipher = createCipheriv('aes-256-gcm', deriveKey(kdf, src.secret, salt), iv);
  cipher.setAAD(prefix);
  const body = Buffer.concat([cipher.update(gz), cipher.final()]);
  return { bytes: new Uint8Array(Buffer.concat([prefix, body, cipher.getAuthTag()])), header };
}

export function readHeader(file: Uint8Array): { header: Header; prefixLength: number } {
  const b = Buffer.from(file);
  if (b.subarray(0, 8).toString('ascii') !== MAGIC) throw new Error('not_a_vinom_backup');
  const len = b.readUInt32BE(8);
  return { header: JSON.parse(b.subarray(12, 12 + len).toString('utf8')) as Header, prefixLength: 12 + len };
}

export function decryptBackup(file: Uint8Array, env: NodeJS.ProcessEnv = process.env): { sql: string; header: Header } {
  const b = Buffer.from(file);
  const { header, prefixLength } = readHeader(b);
  const secret = header.key === 'BACKUP_PASSPHRASE' ? env.BACKUP_PASSPHRASE?.trim() : env.SUPABASE_SECRET_KEY?.trim();
  if (!secret) throw new Error(`missing_${header.key}`);
  const decipher = createDecipheriv('aes-256-gcm', deriveKey(header.kdf, secret, Buffer.from(header.salt, 'base64')), Buffer.from(header.iv, 'base64'));
  decipher.setAAD(b.subarray(0, prefixLength));
  decipher.setAuthTag(b.subarray(b.length - 16));
  const gz = Buffer.concat([decipher.update(b.subarray(prefixLength, b.length - 16)), decipher.final()]);
  if (createHash('sha256').update(gz).digest('hex') !== header.sha256) throw new Error('checksum_mismatch');
  return { sql: gunzipSync(gz).toString('utf8'), header };
}

/** backups/db/vinom-2026-12-24T0412Z-1a2b3c4d.sql.gz.enc */
export function backupKey(now = new Date()): string {
  const d = now.toISOString();
  return `${PREFIX}vinom-${d.slice(0, 10)}T${d.slice(11, 13)}${d.slice(14, 16)}Z-${randomBytes(4).toString('hex')}.sql.gz.enc`;
}

/** Keys to delete so only the newest `keep` backups this job made remain (other files under the prefix are left alone). */
export function keysToPrune(keys: string[], keep = KEEP): string[] {
  return keys.filter((k) => KEY_RE.test(k)).sort().reverse().slice(keep);
}

/** What the restore test (scripts/db-restore.mjs --check) reports. */
export type RestoreCheck = { ok: boolean; ms: number; tables: number; rows: number; mismatches: { table: string; expected: number; got: number }[]; policies: number; policiesExpected: number; functions: number; error?: string };

/** The restore process's result line, only when it really is one (ok flag, row count, mismatch list). */
export function asRestoreCheck(line: string): RestoreCheck | null {
  try {
    const r = JSON.parse(line) as Partial<RestoreCheck> | null;
    if (!r || typeof r.ok !== 'boolean' || !Array.isArray(r.mismatches) || typeof r.rows !== 'number') return null;
    return r as RestoreCheck;
  } catch { return null; }
}
