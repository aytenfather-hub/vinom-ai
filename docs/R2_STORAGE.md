# Cloudflare R2 — ready, off by default

Nothing changes until the owner adds the settings. Every file made before R2 keeps working from Supabase.

## Code
- `lib/server/storage/index.ts` — one storage layer for user files (generations, uploads, avatars).
  - `STORAGE_DRIVER=r2` + all R2 settings → NEW files go to R2, saved in the database as `r2:{path}`.
  - Any R2 write error → the file goes to Supabase as before (2 quick retries, then fallback).
  - Reads, signed links (short-lived, presigned) and deletes go to wherever each file lives.
  - Account erasure also clears the user's R2 folder.
- `lib/site-media.ts` — public site files (showcase, tool cards, hero wall). Supabase unless `NEXT_PUBLIC_SITE_MEDIA_URL` is set.
- Tests: `tests/unit/storage-drivers.test.ts`, `tests/unit/r2-migrate-scripts.test.ts` (local S3 mock, `tests/helpers/s3-mock.ts`).

## Settings (Hostinger → Node.js → Environment variables, names only here)
`STORAGE_DRIVER`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `R2_PUBLIC_URL`, later `NEXT_PUBLIC_SITE_MEDIA_URL`.

## Cloudflare side (owner)
1. R2 → Create bucket (e.g. `vinom-media`).
2. Bucket → Settings → Public access: connect a custom domain (e.g. `media.vinomai.com`) — this DNS record is ADDED in Cloudflare/Hostinger DNS, nothing existing changes.
3. Bucket → Settings → CORS policy (needed for the video cache in the browser):
   `[{"AllowedOrigins":["https://vinomai.com","https://open-deepskyblue-dolphin-04.hostingersite.com"],"AllowedMethods":["GET","HEAD"],"AllowedHeaders":["Range"],"ExposeHeaders":["Content-Length","Content-Range"],"MaxAgeSeconds":86400}]`
4. R2 → Manage API tokens → Create token: "Object Read & Write", this bucket only.

## Order (staging first)
1. Settings on staging → `node scripts/r2-migrate-site.mjs` (dry run) → `--apply --verify-public --out site.json`.
2. Clean run (`ok: true`) → set `NEXT_PUBLIC_SITE_MEDIA_URL` = `R2_PUBLIC_URL/site-media` → Redeploy → check pages.
3. `STORAGE_DRIVER=r2` → make one image → its file is in R2, the library shows it.
4. ⛔ Old users' files: `scripts/r2-migrate-user-files.mjs` only after the owner's written approval
   (`CONFIRM_USER_FILES=yes … --apply --out users.json`), then review and run `users.json.switch.sql`.

## Rollback
- Site files: empty `NEXT_PUBLIC_SITE_MEDIA_URL` + Redeploy.
- New files: empty `STORAGE_DRIVER` (new files go back to Supabase; files already in R2 keep being served from R2 while the R2 settings stay).
- Users' files: run `users.json.rollback.sql`. Originals in Supabase are never deleted by these scripts.
