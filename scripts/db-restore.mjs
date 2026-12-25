#!/usr/bin/env node
/**
 * Opens a VINOM database backup (backups/db/vinom-….sql.gz.enc in R2) and restores or checks it.
 *
 *   node scripts/db-restore.mjs <file> --check              load it into a throwaway in-memory Postgres (PGlite) and
 *                                                          compare every table's row count with the backup's own list
 *   node scripts/db-restore.mjs <file> --sql restore.sql    write the SQL to load into a NEW, empty Supabase project:
 *                                                          psql "<connection string>" -v ON_ERROR_STOP=1 -f restore.sql
 *   add --bare to --sql for a plain Postgres that has no Supabase schemas (adds roles, auth/storage tables)
 *
 * The key is read from the environment, never from the file: BACKUP_PASSPHRASE when the backup was made with it,
 * else SUPABASE_SECRET_KEY (the header says which). The server runs --check after every backup (lib/server/ops/db-backup.ts).
 * Same format as lib/server/ops/backup-file.ts.
 */
import { createDecipheriv, createHash, hkdfSync, scryptSync } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

const MAGIC = 'VINOMDB1';

export function decrypt(file, env = process.env) {
  const b = Buffer.from(file);
  if (b.subarray(0, 8).toString('ascii') !== MAGIC) throw new Error('not_a_vinom_backup');
  const len = b.readUInt32BE(8);
  const prefixLength = 12 + len;
  const header = JSON.parse(b.subarray(12, prefixLength).toString('utf8'));
  const secret = header.key === 'BACKUP_PASSPHRASE' ? env.BACKUP_PASSPHRASE?.trim() : env.SUPABASE_SECRET_KEY?.trim();
  if (!secret) throw new Error(`missing_${header.key}`);
  const salt = Buffer.from(header.salt, 'base64');
  const key = header.kdf === 'scrypt'
    ? scryptSync(secret, salt, 32, { N: 1 << 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 })
    : Buffer.from(hkdfSync('sha256', secret, salt, 'vinom-db-backup-v1', 32));
  const d = createDecipheriv('aes-256-gcm', key, Buffer.from(header.iv, 'base64'));
  d.setAAD(b.subarray(0, prefixLength));
  d.setAuthTag(b.subarray(b.length - 16));
  const gz = Buffer.concat([d.update(b.subarray(prefixLength, b.length - 16)), d.final()]);
  if (createHash('sha256').update(gz).digest('hex') !== header.sha256) throw new Error('checksum_mismatch');
  return { sql: gunzipSync(gz).toString('utf8'), header };
}

export function sections(sql) {
  const out = {};
  let name = 'head';
  for (const part of sql.split(/^-- @section (\w+)$/m)) {
    if (/^\w+$/.test(part)) { name = part; continue; }
    out[name] = (out[name] ?? '') + part;
  }
  out.finish = (out.finish ?? '').replace(/^-- @end\s*$/m, '');
  return out;
}

/** Restores into PGlite and checks it. Returns { ok, ms, tables, rows, mismatches, policies, functions, rls, error? }. */
export async function check(sql, header) {
  const t0 = Date.now();
  const { PGlite } = await import('@electric-sql/pglite');
  const { pgcrypto } = await import('@electric-sql/pglite/contrib/pgcrypto');
  const { uuid_ossp } = await import('@electric-sql/pglite/contrib/uuid_ossp');
  const db = await PGlite.create({ extensions: { pgcrypto, uuid_ossp } });
  const s = sections(sql);
  const result = { ok: false, ms: 0, tables: 0, rows: 0, mismatches: [], policies: 0, policiesExpected: 0, functions: 0, rls: 0 };
  let step = 'prelude';
  try {
    await db.exec(s.prelude);
    step = 'schema';
    await db.exec(s.schema);
    step = 'data';
    for (const line of s.data.split('\n')) if (line.trim()) await db.exec(line);
    step = 'finish';
    await db.exec(s.finish);
    step = 'verify';
    for (const [name, expected] of Object.entries(header.counts)) {
      const [schema, table] = name.split('.');
      const r = await db.query(`select count(*)::int as n from "${schema.replace(/"/g, '""')}"."${table.replace(/"/g, '""')}"`);
      const got = r.rows[0].n;
      result.tables++;
      result.rows += got;
      // cron.job needs pg_cron, which a bare Postgres has not: its rows are kept in the file but not loaded here
      if (got !== expected && name !== 'cron.job') result.mismatches.push({ table: name, expected, got });
    }
    result.policies = (await db.query(`select count(*)::int as n from pg_policies where schemaname in ('public','private','storage')`)).rows[0].n;
    result.policiesExpected = (s.schema.match(/^create policy /gm) ?? []).length + (s.schema.match(/;create policy /g) ?? []).length;
    result.functions = (await db.query(`select count(*)::int as n from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public','private')`)).rows[0].n;
    result.rls = (await db.query(`select count(*)::int as n from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity`)).rows[0].n;
    result.ok = result.mismatches.length === 0 && result.rls === 0 && result.policies >= result.policiesExpected;
    if (result.rls) result.error = `${result.rls} public tables without RLS`;
    else if (result.policies < result.policiesExpected) result.error = `policies ${result.policies}/${result.policiesExpected}`;
  } catch (e) {
    result.error = `${step}: ${(e && e.message) || e}`.slice(0, 300);
  } finally {
    result.ms = Date.now() - t0;
    await db.close().catch(() => undefined);
  }
  return result;
}

async function main() {
  const [file, ...args] = process.argv.slice(2);
  if (!file || file.startsWith('-')) {
    console.error('usage: node scripts/db-restore.mjs <backup.sql.gz.enc> (--check | --sql out.sql [--bare])');
    process.exit(2);
  }
  const { sql, header } = decrypt(readFileSync(file));
  if (args.includes('--check')) {
    const r = await check(sql, header);
    const line = JSON.stringify({ ...r, created: header.created, expectedRows: header.rows });
    console.log(`VINOM_RESTORE ${line}`);
    // tagged, so the parent never mistakes another message on the channel for the result; exit only once it is sent
    if (process.send) process.send({ type: 'vinom-restore', line }, () => process.exit(r.ok ? 0 : 1));
    else process.exit(r.ok ? 0 : 1);
  }
  const i = args.indexOf('--sql');
  if (i >= 0 && args[i + 1]) {
    const s = sections(sql);
    const body = [args.includes('--bare') ? s.prelude : '', s.schema, s.data, s.finish].join('\n');
    writeFileSync(args[i + 1], `-- VINOM backup of ${header.created}: ${header.rows} rows in ${header.tables} tables\n${body}`, { mode: 0o600 });
    console.log(`wrote ${args[i + 1]} (${header.rows} rows, ${header.tables} tables)`);
    return;
  }
  console.log(JSON.stringify({ created: header.created, tables: header.tables, rows: header.rows, key: header.key }));
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  main().catch((e) => { console.error('restore failed:', e && e.message ? e.message : e); process.exit(1); });
}
