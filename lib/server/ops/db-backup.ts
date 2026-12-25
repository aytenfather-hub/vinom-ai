import 'server-only';
import { fork } from 'node:child_process';
import { existsSync } from 'node:fs';
import { unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { createServiceClient } from '@/lib/supabase/admin';
import { R2, r2Config } from '@/lib/server/storage/r2';
import { asRestoreCheck, backupKey, buildSql, encryptBackup, KEEP, keySource, keysToPrune, PREFIX, type Catalog, type CatalogTable, type Ddl, type RestoreCheck } from './backup-file';
export type { RestoreCheck };

/**
 * Free nightly database backup, run by the site (Supabase Free has no backups; the GitHub backup is stopped):
 *   export (service-role SQL functions, no DB password) → gzip → AES-256-GCM → R2 backups/db/ → read it back from R2 →
 *   restore it into a throwaway Postgres (PGlite) in a child process → keep the newest 14 → record it in db_backups.
 * Any failure: admin alert + email. Switch: ops.daily_db_backup (nightly); the admin page can also ask for one now.
 */
const PAGE = 1000;
const CHECK_TIMEOUT_MS = 10 * 60 * 1000;

export type BackupTrigger = 'nightly' | 'manual';
export type BackupResult = { id: string | null; ok: boolean; key?: string; bytes?: number; tables?: number; rows?: number; restore?: RestoreCheck; pruned?: number; error?: string };

/** R2 client for backups: R2_BACKUP_BUCKET (a separate private bucket) when set, else the site's bucket. */
export function backupStore(env: NodeJS.ProcessEnv = process.env): { r2: R2; bucket: string; separate: boolean } | null {
  const cfg = r2Config(env);
  if (!cfg) return null;
  const bucket = env.R2_BACKUP_BUCKET?.trim() || cfg.bucket;
  return { r2: new R2({ ...cfg, bucket }), bucket, separate: bucket !== cfg.bucket };
}

let running = false;
export const backupRunning = () => running;

export async function runDbBackup(trigger: BackupTrigger): Promise<BackupResult> {
  if (running) return { id: null, ok: false, error: 'already_running' };
  running = true;
  const db = createServiceClient();
  let id: string | null = null;
  const t0 = Date.now();
  try {
    const store = backupStore();
    if (!store) throw new Error('R2 is not configured');
    const key = keySource();
    if (!key) throw new Error('no encryption key (BACKUP_PASSPHRASE or SUPABASE_SECRET_KEY)');
    const { data: row } = await db.from('db_backups').insert({ trigger, key_source: key.name }).select('id').single();
    id = row?.id ?? null;

    const cat = await db.rpc('backup_catalog');
    if (cat.error) throw new Error(`catalog: ${cat.error.message}`);
    const ddl = await db.rpc('backup_ddl');
    if (ddl.error) throw new Error(`schema: ${ddl.error.message}`);
    const catalog = cat.data as Catalog;
    async function* pages(t: CatalogTable) {
      for (let offset = 0; ; offset += PAGE) {
        const r = await db.rpc('backup_rows', { p_schema: t.s, p_table: t.t, p_offset: offset, p_limit: PAGE });
        if (r.error) throw new Error(`rows ${t.s}.${t.t}: ${r.error.message}`);
        const page = (r.data ?? []) as unknown[];
        yield page;
        if (page.length < PAGE) return;
      }
    }
    const created = new Date();
    const { sql, counts, rows } = await buildSql(catalog, ddl.data as Ddl, pages);
    const { bytes, header } = encryptBackup(sql, { created: created.toISOString(), counts, rows });
    const objectKey = backupKey(created);
    await store.r2.put(objectKey, bytes, 'application/octet-stream', { sha256: header.sha256, rows: String(rows) });
    const head = await store.r2.head(objectKey);
    if (!head || head.size !== bytes.length) throw new Error('uploaded size does not match');

    // read the copy back from R2 (not the one in memory) and restore it into a throwaway Postgres
    const stored = await store.r2.get(objectKey);
    if (!stored || stored.length !== bytes.length) throw new Error('could not read the backup back from R2');
    const restore = await restoreCheck(stored);
    if (!restore.ok) throw Object.assign(new Error(`restore test failed: ${restore.error ?? (JSON.stringify(restore.mismatches ?? []) || '').slice(0, 200)}`), { restore, objectKey, size: bytes.length, rows });

    const keys = await store.r2.list(PREFIX);
    const prune = keysToPrune(keys, KEEP);
    if (prune.length) await store.r2.remove(prune);

    const result: BackupResult = { id, ok: true, key: objectKey, bytes: bytes.length, tables: Object.keys(counts).length, rows, restore, pruned: prune.length };
    if (id) {
      await db.from('db_backups').update({
        finished_at: new Date().toISOString(), ok: true, object_key: objectKey, bytes: bytes.length, tables: result.tables, rows,
        sha256: header.sha256, restore_ok: true, restore_ms: restore.ms, restore_detail: restore,
      }).eq('id', id);
    }
    console.log(`[db-backup] OK ${trigger} ${objectKey} ${bytes.length}B ${rows} rows, restore ${restore.ms}ms, pruned ${prune.length}, ${Date.now() - t0}ms`);
    return result;
  } catch (e) {
    const err = e as Error & { restore?: RestoreCheck; objectKey?: string; size?: number; rows?: number };
    // where it failed: the first frames of the stack (file and line only, never data)
    const where = String(err?.stack ?? '').split('\n').slice(1, 4).map((l) => l.trim().replace(/^at /, '')).join(' < ');
    const msg = `${err?.message ?? 'error'}${err?.restore || !where ? '' : ` @ ${where}`}`.slice(0, 600);
    console.error(`[db-backup] FAILED ${trigger}: ${msg}`);
    if (id) {
      await db.from('db_backups').update({
        finished_at: new Date().toISOString(), ok: false, error: msg, object_key: err.objectKey ?? null, bytes: err.size ?? null, rows: err.rows ?? null,
        restore_ok: err.restore ? false : null, restore_ms: err.restore?.ms ?? null, restore_detail: err.restore ?? null,
      }).eq('id', id).then(() => undefined, () => undefined);
    }
    await alertBackupFailed(msg, trigger);
    return { id, ok: false, error: msg, restore: err.restore };
  } finally {
    running = false;
  }
}

async function alertBackupFailed(msg: string, trigger: BackupTrigger) {
  try {
    const db = createServiceClient();
    await db.rpc('raise_admin_alert', {
      p_kind: 'db_backup_failed', p_severity: 'critical', p_title: 'Database backup failed',
      p_details: { error: msg, trigger, at: new Date().toISOString() }, p_dedupe: `db-backup:${new Date().toISOString().slice(0, 13)}`,
    });
    await (await import('@/lib/server/email/admin-alerts')).emailAdminAlerts();
  } catch (e) {
    console.error('[db-backup] alert failed:', e instanceof Error ? e.message.slice(0, 160) : e);
  }
}

/**
 * Restores the encrypted file into PGlite in a separate Node process (scripts/db-restore.mjs --check), so the
 * ~0.5 GB a Postgres-in-WASM needs is never taken from the website's own process, and is returned when it exits.
 */
export async function restoreCheck(file: Uint8Array): Promise<RestoreCheck> {
  // built at run time on purpose: the bundler must not try to pull the script into the server bundle
  const parts = ['scripts', 'db-restore.mjs'];
  const script = join(process.cwd(), ...parts);
  if (!existsSync(script)) return fail('scripts/db-restore.mjs is missing on the server');
  const path = join(tmpdir(), `vinom-backup-${randomBytes(8).toString('hex')}.enc`);
  await writeFile(path, file, { mode: 0o600 });
  try {
    return await new Promise<RestoreCheck>((resolve) => {
      let message = '';
      let errText = '';
      // NODE_OPTIONS left out: the host's own preload hooks must not run in (or talk through) the restore process
      const env = { ...process.env, NODE_OPTIONS: '' };
      const child = fork(script, [path, '--check'], { cwd: process.cwd(), env, execArgv: ['--max-old-space-size=1024'], stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
      let other = '';
      const timer = setTimeout(() => { child.kill('SIGKILL'); resolve(fail('restore test timed out')); }, CHECK_TIMEOUT_MS);
      child.on('message', (m: unknown) => {
        const msg = m as { type?: string; line?: string } | null;
        if (msg && msg.type === 'vinom-restore' && typeof msg.line === 'string') message = msg.line;
        else if (!other) other = JSON.stringify(m)?.slice(0, 120) ?? String(m);
      });
      let outText = '';
      child.stdout?.on('data', (d) => { outText = (outText + String(d)).slice(-4000); });
      child.stderr?.on('data', (d) => { errText = (errText + String(d)).slice(-300); });
      child.on('error', (e) => { clearTimeout(timer); resolve(fail(e.message)); });
      child.on('close', (code) => {
        clearTimeout(timer);
        // the result line also goes to stdout: use it when the IPC message did not arrive
        if (!message) message = outText.split('\n').filter((l) => l.startsWith('VINOM_RESTORE ')).pop()?.slice('VINOM_RESTORE '.length) ?? '';
        const parsed = asRestoreCheck(message);
        resolve(parsed ?? fail(`restore process exited ${code}: ${(errText.trim() || outText.trim() || (other && `unexpected message ${other}`) || 'no output').slice(-200)}`));
      });
    });
  } finally {
    await unlink(path).catch(() => undefined);
  }
}

const fail = (error: string): RestoreCheck => ({ ok: false, ms: 0, tables: 0, rows: 0, mismatches: [], policies: 0, policiesExpected: 0, functions: 0, error });

/** A "back up now" asked from the admin page (any server instance takes it, exactly once). */
export async function takeBackupRequest(): Promise<boolean> {
  const db = createServiceClient();
  const { data, error } = await db.from('job_requests').delete().eq('job', 'db-backup').select('job');
  return !error && !!data?.length;
}
