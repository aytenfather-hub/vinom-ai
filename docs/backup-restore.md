# Database backup and restore

## What runs
- **Every night** (switch `ops.daily_db_backup`) and on **Admin › System › Back up now**, the live site exports the whole
  database through service-role-only SQL functions (`backup_catalog`, `backup_ddl`, `backup_rows`). No database
  password is used.
- What is in it: schemas `public` and `private` in full (tables, data, functions, constraints, indexes, triggers, RLS
  policies, grants, sequences), `auth` (users, identities, sessions…), the `storage.buckets` / `storage.objects` file
  list and their policies, the migration history and the cron jobs.
- What is **not** in it: the files themselves (images, videos, audio). They live in Supabase Storage / R2 and are not
  copied by this backup.
- The file is gzip + AES-256-GCM, stored privately in R2 at `backups/db/vinom-<time>-<id>.sql.gz.enc`
  (bucket `R2_BACKUP_BUCKET`, or `R2_BUCKET` when that is empty). The newest **14** are kept.
- After every upload the site reads the file back from R2 and restores it into a throwaway Postgres (PGlite) in a child
  process: every table's row count must match, every policy must load, and no public table may be left without RLS.
  The result is in `public.db_backups` and on the admin page. A failure raises a critical admin alert and an email.

## The key
- If `BACKUP_PASSPHRASE` (16+ characters) is set in Hostinger, it is the key (scrypt).
- Otherwise the key is derived from `SUPABASE_SECRET_KEY` (HKDF). **If that key is rotated, older backups need the old
  key to open.** Keep a copy of the key you use somewhere offline (a password manager).
- The file header says which one was used; it never contains the key.

## Restore
1. Download the file from R2 (Cloudflare dashboard › R2 › bucket › `backups/db/`).
2. Check it opens and restores (no database needed):
   ```bash
   SUPABASE_SECRET_KEY=… node scripts/db-restore.mjs vinom-….sql.gz.enc --check
   ```
3. Write the SQL (file mode 0600; it holds customer data, delete it after use):
   ```bash
   SUPABASE_SECRET_KEY=… node scripts/db-restore.mjs vinom-….sql.gz.enc --sql restore.sql
   ```
   - Into a **new Supabase project**: run `restore.sql` there with `psql` (Supabase already has the auth/storage
     schemas, so the `prelude` section is skipped automatically).
   - Into a **bare Postgres**: add `--bare` so the prelude (roles, auth/storage tables) is included.
4. Point the site's `NEXT_PUBLIC_SUPABASE_URL` / keys at the restored project, then upload the files again from R2 if the
   Storage buckets are lost too.

## Tests
- `npx vitest run tests/unit/db-backup.test.ts`: file format, encryption, restore into PGlite, retention, alerts.
- `bash scripts/db-test-local.sh`: full round trip against a local Postgres with every migration (export, encrypt,
  PGlite restore, then restore into an empty database and compare every table, policy, function, index, constraint,
  trigger and sequence).
