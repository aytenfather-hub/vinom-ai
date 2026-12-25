#!/usr/bin/env node
/**
 * Backup round trip on a local throwaway Postgres (run by scripts/db-test-local.sh after the migrations and tests):
 * export with the same SQL functions and file code the live server uses → encrypt → open with scripts/db-restore.mjs →
 *   1) --check: restore into PGlite and compare row counts
 *   2) --sql --bare: restore into a second, empty local Postgres with psql and compare every table's rows (md5)
 * Uses PGHOST/PGPORT/PGUSER from the environment. Nothing here touches a real Supabase project.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createJiti } from 'jiti';

const root = new URL('..', import.meta.url).pathname;
const jiti = createJiti(import.meta.url);
const { buildSql, encryptBackup } = await jiti.import(join(root, 'lib/server/ops/backup-file.ts'));

const psql = (db, sql) => execFileSync('psql', ['-X', '-q', '-t', '-A', '-v', 'ON_ERROR_STOP=1', '-d', db, '-c', sql], { encoding: 'utf8', maxBuffer: 1 << 30 }).trim();
const SRC = process.env.PGDATABASE || 'postgres';
const env = { ...process.env, SUPABASE_SECRET_KEY: 'sb_secret_local_test_only_0123456789', BACKUP_PASSPHRASE: '' };

// tricky values: Arabic, quotes, dollar signs, a backslash, bytea-like text, nulls
psql(SRC, `insert into auth.users (id, email, raw_user_meta_data) values ('00000000-0000-4000-8000-0000000000aa', 'backup@test.local', '{"name":"موسى $$ ''q'' \\\\ end"}') on conflict do nothing`);

const catalog = JSON.parse(psql(SRC, 'select public.backup_catalog()'));
const ddl = JSON.parse(psql(SRC, 'select public.backup_ddl()'));
const LIMIT = 7; // tiny pages so paging is exercised
async function* pages(t) {
  for (let offset = 0; ; offset += LIMIT) {
    const page = JSON.parse(psql(SRC, `select public.backup_rows('${t.s}', '${t.t}', ${offset}, ${LIMIT})`));
    yield page;
    if (page.length < LIMIT) return;
  }
}
const { sql, counts, rows } = await buildSql(catalog, ddl, pages);
const { bytes, header } = encryptBackup(sql, { created: new Date().toISOString(), counts, rows }, env);
const dir = mkdtempSync(join(tmpdir(), 'vinom-backup-'));
const file = join(dir, 'b.sql.gz.enc');
writeFileSync(file, bytes);
console.log(`  backup: ${catalog.tables.length} tables, ${rows} rows, ${bytes.length} bytes (key ${header.key})`);
for (const t of catalog.tables) if (counts[`${t.s}.${t.t}`] !== t.rows) throw new Error(`count drift ${t.s}.${t.t}: ${t.rows} vs ${counts[`${t.s}.${t.t}`]}`);

// 1) PGlite
const out = execFileSync('node', [join(root, 'scripts/db-restore.mjs'), file, '--check'], { encoding: 'utf8', env }).trim().split('\n').pop();
const r = JSON.parse(out);
console.log(`  PGlite restore: ok=${r.ok} tables=${r.tables} rows=${r.rows} policies=${r.policies}/${r.policiesExpected} functions=${r.functions} ${r.ms}ms${r.error ? ' error=' + r.error : ''}`);
if (!r.ok) process.exit(1);

// 2) a second empty Postgres database through psql, then compare data table by table
const DST = 'vinom_restore_test';
psql(SRC, `drop database if exists ${DST}`);
psql(SRC, `create database ${DST}`);
const restoreSql = join(dir, 'restore.sql');
execFileSync('node', [join(root, 'scripts/db-restore.mjs'), file, '--sql', restoreSql, '--bare'], { env });
execFileSync('psql', ['-X', '-q', '-v', 'ON_ERROR_STOP=1', '-d', DST, '-f', restoreSql], { stdio: ['ignore', 'ignore', 'pipe'] });
let same = 0;
for (const t of catalog.tables) {
  if (t.s === 'cron') continue;
  const cols = t.cols.map((c) => `"${c.n}"`).join(', ');
  const order = t.pk.length ? t.pk.map((c) => `"${c}"`).join(', ') : cols;
  const q = `select md5(coalesce(string_agg(x::text, '|' order by ${order.split(', ').map((c, i) => `k${i}`).join(', ')}), '')) from (select row(${cols})::text as x, ${order.split(', ').map((c, i) => `${c} as k${i}`).join(', ')} from "${t.s}"."${t.t}") s`;
  const a = psql(SRC, q);
  const b = psql(DST, q);
  if (a !== b) throw new Error(`data differs after restore: ${t.s}.${t.t}`);
  same++;
}
const pol = (db) => psql(db, `select count(*) from pg_policies where schemaname in ('public','private')`);
const fns = (db) => psql(db, `select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','private')`);
const idx = (db) => psql(db, `select count(*) from pg_indexes where schemaname in ('public','private')`);
const con = (db) => psql(db, `select count(*) from pg_constraint k join pg_namespace n on n.oid=k.connamespace where n.nspname in ('public','private') and k.contype in ('p','u','c','f','x')`);
const trg = (db) => psql(db, `select count(*) from pg_trigger t join pg_proc p on p.oid=t.tgfoid join pg_namespace n on n.oid=p.pronamespace where not t.tgisinternal and n.nspname in ('public','private')`);
const seq = (db) => psql(db, `select coalesce(string_agg(sequencename||'='||coalesce(last_value::text,'-'), ',' order by sequencename), '') from pg_sequences where schemaname in ('public','private')`);
for (const [name, f] of Object.entries({ policies: pol, functions: fns, indexes: idx, constraints: con, triggers: trg, sequences: seq })) {
  const a = f(SRC), b = f(DST);
  if (a !== b) throw new Error(`${name} differ after restore: ${a} vs ${b}`);
  console.log(`  ${name}: ${a.length > 40 ? 'same' : a} ✓`);
}
console.log(`  psql restore into an empty database: ${same} tables identical ✓`);
