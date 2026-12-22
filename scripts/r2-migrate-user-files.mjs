#!/usr/bin/env node
/**
 * Copy USERS' files (Supabase buckets generations, uploads, avatars) to Cloudflare R2.
 * ⛔ Run with --apply only after the owner's written approval (a stop point in the plan).
 *
 *   node scripts/r2-migrate-user-files.mjs                       dry run: counts and sizes, writes nothing
 *   CONFIRM_USER_FILES=yes node scripts/r2-migrate-user-files.mjs --apply --out run.json
 *        copy + verify each file (size + sha256 read back from R2). Supabase originals are never deleted or changed.
 *        Also writes run.json.switch.sql and run.json.rollback.sql (nothing is run on the database by this script).
 *
 * The app keeps reading every file from Supabase until switch.sql is run: it prefixes the database paths of the
 * VERIFIED files with "r2:" (assets, character_images, generations.outputs, profiles.avatar_path), after which those
 * files are read and signed from R2. rollback.sql removes the prefix again; the originals are still in Supabase.
 * Deleting the Supabase copies is a separate, later decision and is NOT part of this script.
 */
import { writeFileSync } from 'node:fs';
import { copyBucket, parseArgs, r2Storage, readConfig, summarize, supabaseStorage } from './r2/lib.mjs';

export const USER_BUCKETS = ['generations', 'uploads', 'avatars'];

const lit = (s) => `'${String(s).replace(/'/g, "''")}'`;
/** SQL that points the verified files at R2 (and its exact reverse). Pure: unit-tested. */
export function switchSql(rows) {
  const ok = rows.filter((r) => r.status === 'copied' || r.status === 'skipped-same');
  if (!ok.length) return { switchSql: '-- nothing verified, nothing to switch\n', rollbackSql: '-- nothing to roll back\n', count: 0 };
  const values = ok.map((r) => `(${lit(r.bucket)}, ${lit(r.path)})`).join(',\n  ');
  const head = `begin;\ncreate temp table r2_moved(bucket text, path text) on commit drop;\ninsert into r2_moved values\n  ${values};\n`;
  const sw = `${head}
update public.assets a set storage_path = 'r2:' || a.storage_path
  from r2_moved m where m.path = a.storage_path and m.bucket = case when a.source = 'upload' then 'uploads' else 'generations' end;
update public.character_images c set storage_path = 'r2:' || c.storage_path
  from r2_moved m where m.path = c.storage_path and m.bucket in ('generations', 'uploads');
update public.profiles p set avatar_path = 'r2:' || p.avatar_path
  from r2_moved m where m.bucket = 'avatars' and m.path = p.avatar_path;
update public.generations g set outputs = (
    select jsonb_agg(case when o->>'path' in (select path from r2_moved where bucket = 'generations')
                          then jsonb_set(o, '{path}', to_jsonb('r2:' || (o->>'path'))) else o end order by i)
    from jsonb_array_elements(g.outputs) with ordinality as e(o, i))
  where jsonb_typeof(g.outputs) = 'array'
    and exists (select 1 from jsonb_array_elements(g.outputs) o where o->>'path' in (select path from r2_moved where bucket = 'generations'));
commit;
`;
  const rb = `${head}
update public.assets a set storage_path = substr(a.storage_path, 4)
  from r2_moved m where a.storage_path = 'r2:' || m.path;
update public.character_images c set storage_path = substr(c.storage_path, 4)
  from r2_moved m where c.storage_path = 'r2:' || m.path;
update public.profiles p set avatar_path = substr(p.avatar_path, 4)
  from r2_moved m where m.bucket = 'avatars' and p.avatar_path = 'r2:' || m.path;
update public.generations g set outputs = (
    select jsonb_agg(case when o->>'path' like 'r2:%' and substr(o->>'path', 4) in (select path from r2_moved where bucket = 'generations')
                          then jsonb_set(o, '{path}', to_jsonb(substr(o->>'path', 4))) else o end order by i)
    from jsonb_array_elements(g.outputs) with ordinality as e(o, i))
  where jsonb_typeof(g.outputs) = 'array'
    and exists (select 1 from jsonb_array_elements(g.outputs) o where o->>'path' like 'r2:%');
commit;
`;
  return { switchSql: sw, rollbackSql: rb, count: ok.length };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.apply && process.env.CONFIRM_USER_FILES !== 'yes') {
    console.error('Refusing: copying users\' files needs the owner\'s approval. Set CONFIRM_USER_FILES=yes together with --apply.');
    process.exit(3);
  }
  const cfg = readConfig();
  if (cfg.missing.length) { console.error(`Missing settings (environment variables): ${cfg.missing.join(', ')}`); process.exit(2); }
  const sb = supabaseStorage(cfg.sb), r2 = r2Storage(cfg.r2);
  console.log(args.apply ? 'Copying users\' files → R2 (originals stay in Supabase)…' : 'DRY RUN (nothing is written). Needs --apply and CONFIRM_USER_FILES=yes to copy.');
  const rows = [];
  for (const bucket of USER_BUCKETS) {
    rows.push(...(await copyBucket({ sb, r2, bucket, prefix: args.prefix, apply: args.apply, log: (r) => { if (r.status !== 'would-copy' && r.status !== 'copied') console.log(`${r.status.padEnd(15)} ${r.key}${r.note ? `  (${r.note})` : ''}`); } })));
  }
  const summary = summarize(rows);
  console.log(JSON.stringify(summary, null, 2));
  if (args.out) {
    writeFileSync(args.out, JSON.stringify({ at: new Date().toISOString(), apply: args.apply, summary, rows }, null, 2));
    if (args.apply) {
      const s = switchSql(rows);
      writeFileSync(`${args.out}.switch.sql`, s.switchSql);
      writeFileSync(`${args.out}.rollback.sql`, s.rollbackSql);
      console.log(`${s.count} verified files. Review then run ${args.out}.switch.sql (reverse: ${args.out}.rollback.sql).`);
    }
  }
  process.exit(summary.ok ? 0 : 1);
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
