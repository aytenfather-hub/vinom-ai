import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { asRestoreCheck, buildSql, decryptBackup, encryptBackup, insertSql, keysToPrune, keySource, readHeader, backupKey, KEY_RE, type Catalog, type CatalogTable } from '@/lib/server/ops/backup-file';
import { alertsFor, FREE_LIMITS, meters, type UsageSnapshot } from '@/lib/server/ops/usage-limits';
// the restore tool the owner (and the server's restore test) uses: same format, written in plain JS
// @ts-expect-error plain .mjs script without types
import { check, decrypt, sections } from '../../scripts/db-restore.mjs';

const env = { SUPABASE_SECRET_KEY: 'sb_secret_test_only_abcdefghijklmnop' } as unknown as NodeJS.ProcessEnv;

const table = (over: Partial<CatalogTable> = {}): CatalogTable => ({
  s: 'public', t: 'notes', pk: ['id'], rows: 2,
  cols: [
    { n: 'id', g: false, i: true, ty: 'bigint', j: false },
    { n: 'body', g: false, i: false, ty: 'text', j: false },
    { n: 'meta', g: false, i: false, ty: 'jsonb', j: true },
    { n: 'len', g: true, i: false, ty: 'integer', j: false },
  ],
  ...over,
});

describe('database backup file', () => {
  it('encrypts and opens again (server code and the restore script agree), and refuses a changed file', () => {
    const { bytes, header } = encryptBackup('select 1;', { created: '2026-12-24T04:00:00Z', counts: { 'public.notes': 2 }, rows: 2 }, env);
    expect(header.key).toBe('SUPABASE_SECRET_KEY');
    expect(header.kdf).toBe('hkdf');
    expect(JSON.stringify(header)).not.toContain(env.SUPABASE_SECRET_KEY); // the key is never in the file
    expect(Buffer.from(bytes).toString('latin1')).not.toContain('select 1');
    expect(decryptBackup(bytes, env).sql).toBe('select 1;');
    expect(decrypt(bytes, env).sql).toBe('select 1;');
    const bad = new Uint8Array(bytes); bad[bad.length - 20] ^= 1;
    expect(() => decryptBackup(bad, env)).toThrow();
    expect(() => decrypt(bytes, { SUPABASE_SECRET_KEY: 'sb_secret_wrong_key_000000000000' })).toThrow();
    expect(readHeader(bytes).header.counts).toEqual({ 'public.notes': 2 });
  });

  it('uses BACKUP_PASSPHRASE (scrypt) when it is set', () => {
    const e = { ...env, BACKUP_PASSPHRASE: 'a long passphrase for backups' } as unknown as NodeJS.ProcessEnv;
    expect(keySource(e)?.name).toBe('BACKUP_PASSPHRASE');
    const { bytes, header } = encryptBackup('x', { created: 'now', counts: {}, rows: 0 }, e);
    expect(header.kdf).toBe('scrypt');
    expect(decrypt(bytes, e).sql).toBe('x');
    expect(() => decrypt(bytes, env)).toThrow(/BACKUP_PASSPHRASE/);
    expect(keySource({ BACKUP_PASSPHRASE: 'short' } as unknown as NodeJS.ProcessEnv)).toBeNull(); // too short and no secret key
  });

  it('writes one INSERT per page: no generated columns, json kept as text, identity kept, data safely quoted', () => {
    const sql = insertSql(table(), [{ id: 1, body: "it's $$ موسى", meta: 'null' }, { id: 2, body: null, meta: null }]);
    expect(sql).toMatch(/^insert into "public"\."notes" \("id", "body", "meta"\) overriding system value select "id", "body", "meta"::jsonb from jsonb_to_recordset\(/);
    expect(sql).toContain('as x("id" bigint, "body" text, "meta" text)');
    expect(sql).not.toContain('"len"');
    const tag = /(\$vinom_[0-9a-f]+\$)/.exec(sql)![1];
    expect(sql.split(tag).length).toBe(3); // opens and closes once: the data cannot end the literal
    const cron = insertSql(table({ s: 'cron', t: 'job', cols: [{ n: 'jobid', g: false, i: false, ty: 'bigint', j: false }] }), [{ jobid: 1 }]);
    expect(cron).toMatch(/^do \$vinom_\w+\$ begin insert into "cron"\."job".* exception when others then raise notice/);
  });

  it('builds the sections in order and restores sequences', async () => {
    const cat: Catalog = { tables: [table()], sequences: [{ s: 'public', n: 'invoice_no', last: 41 }, { s: 'public', n: 'unused', last: null }], server_version: '17.6', at: 'now' };
    async function* pages() { yield [{ id: 1, body: 'a', meta: '{}' }]; yield [{ id: 2, body: 'b', meta: '[]' }]; yield []; }
    const { sql, counts, rows } = await buildSql(cat, { prelude: '-- pre', schema: '-- sch' }, pages);
    expect(counts).toEqual({ 'public.notes': 2 });
    expect(rows).toBe(2);
    const s = sections(sql);
    expect(Object.keys(s)).toEqual(['head', 'prelude', 'schema', 'data', 'finish']);
    expect(s.data.match(/^insert into/gm)).toHaveLength(2);
    expect(s.finish).toContain(`select pg_catalog.setval('"public"."invoice_no"', 41, true);`);
    expect(s.finish).not.toContain('unused');
  });

  it('restores into a throwaway Postgres (PGlite) and checks every row count', async () => {
    const t = table({ t: 'notes', cols: table().cols });
    const cat: Catalog = { tables: [t], sequences: [], server_version: '17', at: 'now' };
    const ddl = {
      prelude: "do $r$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if; end $r$;",
      schema: 'create table public.notes (id bigint generated by default as identity primary key, body text, meta jsonb, len integer generated always as (length(body)) stored);\nalter table public.notes enable row level security;\ndrop policy if exists p on public.notes;create policy p on public.notes as permissive for select to anon using (true);',
    };
    async function* pages() { yield [{ id: 1, body: 'مرحبا', meta: 'null' }, { id: 2, body: null, meta: null }, { id: 3, body: 'x', meta: '{"a":[1,2]}' }]; }
    const { sql, counts, rows } = await buildSql(cat, ddl, pages);
    const { bytes } = encryptBackup(sql, { created: 'now', counts, rows }, env);
    const { sql: opened, header } = decrypt(bytes, env);
    const r = await check(opened, header);
    expect(r.error).toBeUndefined();
    expect(r).toMatchObject({ ok: true, tables: 1, rows: 3, mismatches: [], policies: 1, policiesExpected: 1 });
    // a backup whose counts do not match what loads is reported, not passed
    const r2 = await check(opened, { ...header, counts: { 'public.notes': 4 } });
    expect(r2.ok).toBe(false);
    expect(r2.mismatches).toEqual([{ table: 'public.notes', expected: 4, got: 3 }]);
  }, 60_000);

  it('keeps the newest 14 backups and never touches other files', () => {
    const keys = Array.from({ length: 17 }, (_, i) => `backups/db/vinom-2026-12-${String(i + 1).padStart(2, '0')}T0412Z-0000000${i % 10}.sql.gz.enc`);
    const prune = keysToPrune([...keys, 'backups/db/notes.txt', 'backups/db/vinom-old.dump.gpg', 'generations/x.mp4']);
    expect(prune).toEqual(keys.slice(0, 3).reverse());
    expect(KEY_RE.test(backupKey(new Date('2026-12-24T04:12:00Z')))).toBe(true);
  });
});

describe('restore test result', () => {
  it('accepts only a real result line from the restore process', () => {
    const good = { ok: true, ms: 5, tables: 2, rows: 9, mismatches: [], policies: 3, policiesExpected: 3, functions: 1 };
    expect(asRestoreCheck(JSON.stringify(good))).toEqual(good);
    expect(asRestoreCheck('{"type":"ready"}')).toBeNull(); // another message on the channel (the host's own)
    expect(asRestoreCheck('{"ok":false}')).toBeNull();
    expect(asRestoreCheck('')).toBeNull();
    expect(asRestoreCheck('not json')).toBeNull();
    expect(asRestoreCheck('null')).toBeNull();
  });
});

describe('Supabase usage against the Free plan', () => {
  const snap = (over: Partial<UsageSnapshot> = {}): UsageSnapshot => ({
    at: 'now', db_bytes: 30 * 1024 * 1024, storage_bytes: 100 * 1024 * 1024, db_connections: 14, max_connections: 60,
    realtime_subscriptions: 3, mau: 40, users: 90, peak: { db_connections: 20, realtime_subscriptions: 150, samples: 10 }, ...over,
  });

  it('turns readings into meters, using this month’s peak for connections; egress is never guessed', () => {
    const ms = meters(snap());
    expect(ms.map((m) => m.id)).toEqual(['dbSize', 'storageSize', 'dbConnections', 'realtime', 'mau', 'egress']);
    expect(ms.find((m) => m.id === 'dbSize')).toMatchObject({ pct: 6, level: 'ok' });
    expect(ms.find((m) => m.id === 'realtime')).toMatchObject({ peak: 150, pct: 75, level: 'warn' });
    expect(ms.find((m) => m.id === 'egress')).toMatchObject({ used: null, pct: null, level: 'unknown', limit: FREE_LIMITS.egress });
  });

  it('alerts at 70% (warning) and 90% (critical), once a month per level', () => {
    const now = new Date('2026-12-24T05:00:00Z');
    const a = alertsFor(meters(snap({ db_bytes: 460 * 1024 * 1024 })), now);
    expect(a).toEqual([
      { id: 'dbSize', pct: 92, severity: 'critical', dedupe: 'usage:dbSize:2026-12:critical' },
      { id: 'realtime', pct: 75, severity: 'warning', dedupe: 'usage:realtime:2026-12:warning' },
    ]);
    expect(alertsFor(meters(snap({ peak: { db_connections: 1, realtime_subscriptions: 1, samples: 1 } })), now)).toEqual([]);
  });
});

describe('backup migration', () => {
  const sql = readFileSync('supabase/migrations/20261224030000_db_backup.sql', 'utf8');
  it('is additive, keeps the export functions server-only, and starts with the nightly switch off', () => {
    expect(sql).not.toMatch(/\bdrop\s+(table|column|schema|function)\b|\btruncate\b/i);
    for (const fn of ['backup_catalog()', 'backup_rows(text, text, integer, integer)', 'backup_ddl()', 'ops_usage_snapshot()', 'ops_record_usage()']) {
      expect(sql).toContain(`revoke all on function public.${fn} from public, anon, authenticated;`);
      expect(sql).toContain(`grant execute on function public.${fn} to service_role;`);
    }
    for (const t of ['db_backups', 'job_requests', 'ops_usage_samples']) {
      expect(sql).toContain(`alter table public.${t} enable row level security;`);
      expect(sql).toMatch(new RegExp(`create policy \\w+ on public\\.${t} for select to authenticated using \\(\\(select private\\.is_admin\\(\\)\\)\\)`));
    }
    expect(sql).toMatch(/'ops\.daily_db_backup', '[^']*', false, 100\)/);
  });
});
