#!/usr/bin/env node
/**
 * Copy the PUBLIC site files (Supabase bucket `site-media`: showcase, tool cards, hero wall) to Cloudflare R2.
 *
 *   node scripts/r2-migrate-site.mjs                    dry run: lists what would be copied, writes nothing
 *   node scripts/r2-migrate-site.mjs --apply            copy + verify (size and sha256 read back from R2)
 *   node scripts/r2-migrate-site.mjs --apply --verify-public   also download each file through R2_PUBLIC_URL and compare
 *   options: --prefix v2   (one folder only)   --out report.json
 *
 * Never deletes or changes anything in Supabase. Safe to run again (files already copied are skipped).
 * After a clean run (ok: true), set NEXT_PUBLIC_SITE_MEDIA_URL = R2_PUBLIC_URL + "/site-media" and rebuild:
 * the pages then load these files from R2. Unset it to go back to Supabase at once.
 */
import { writeFileSync } from 'node:fs';
import { copyBucket, parseArgs, publicVerifier, r2Storage, readConfig, summarize, supabaseStorage } from './r2/lib.mjs';

const args = parseArgs(process.argv.slice(2));
const cfg = readConfig();
if (cfg.missing.length) {
  console.error(`Missing settings (environment variables): ${cfg.missing.join(', ')}`);
  process.exit(2);
}
if (args.verifyPublic && !cfg.r2.publicUrl) { console.error('--verify-public needs R2_PUBLIC_URL'); process.exit(2); }
console.log(args.apply ? 'Copying site-media → R2 (originals stay in Supabase)…' : 'DRY RUN (nothing is written). Add --apply to copy.');
const rows = await copyBucket({
  sb: supabaseStorage(cfg.sb), r2: r2Storage(cfg.r2), bucket: 'site-media', prefix: args.prefix, apply: args.apply,
  verifyPublic: args.apply && args.verifyPublic ? publicVerifier(cfg.r2.publicUrl) : null,
  log: (r) => console.log(`${r.status.padEnd(15)} ${String(r.size).padStart(10)}  ${r.path}${r.note ? `  (${r.note})` : ''}`),
});
const summary = summarize(rows);
console.log(JSON.stringify(summary, null, 2));
if (args.out) writeFileSync(args.out, JSON.stringify({ at: new Date().toISOString(), apply: args.apply, summary, rows }, null, 2));
process.exit(summary.ok ? 0 : 1);
