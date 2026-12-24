-- Free database backup run by the site itself (additive). The Supabase Free plan has no automatic backups and the
-- GitHub backup (backup.yml) stopped with the GitHub billing lock, so the server exports the database through these
-- service-role-only functions, encrypts the file, stores it in R2 (backups/db/, newest 14 kept) and proves every copy
-- restores by loading it into a throwaway Postgres (PGlite). No database password is needed.
--   backup_catalog()  the tables to copy, their columns and exact row counts
--   backup_ddl()      the schema as SQL: tables, functions, constraints, indexes, triggers, RLS policies, grants
--   backup_rows()     one page of one table as JSON
-- Also: db_backups (one row per backup, for the admin page), job_requests ("run now" from the admin page),
-- ops_usage_samples + ops_usage_snapshot() (Supabase usage against the Free plan limits).

create schema if not exists private;

-- ------------------------------------------------------------------ records
create table if not exists public.db_backups (
  id             uuid primary key default gen_random_uuid(),
  created_at     timestamptz not null default now(),
  finished_at    timestamptz,
  trigger        text not null default 'nightly' check (trigger in ('nightly', 'manual')),
  ok             boolean,
  object_key     text,
  bytes          bigint,
  tables         integer,
  rows           bigint,
  sha256         text,
  key_source     text,
  restore_ok     boolean,
  restore_ms     integer,
  restore_detail jsonb,
  error          text
);
create index if not exists db_backups_created_idx on public.db_backups (created_at desc);
alter table public.db_backups enable row level security;
drop policy if exists db_backups_admin_read on public.db_backups;
create policy db_backups_admin_read on public.db_backups for select to authenticated using ((select private.is_admin()));

create table if not exists public.job_requests (
  job          text primary key,
  requested_at timestamptz not null default now(),
  requested_by uuid references auth.users(id) on delete set null
);
alter table public.job_requests enable row level security;
drop policy if exists job_requests_admin_read on public.job_requests;
create policy job_requests_admin_read on public.job_requests for select to authenticated using ((select private.is_admin()));

create table if not exists public.ops_usage_samples (
  taken_at timestamptz primary key default now(),
  data     jsonb not null
);
alter table public.ops_usage_samples enable row level security;
drop policy if exists ops_usage_samples_admin_read on public.ops_usage_samples;
create policy ops_usage_samples_admin_read on public.ops_usage_samples for select to authenticated using ((select private.is_admin()));

-- signup_sources had RLS on and no policy (deny-all: safe, but every table must have an explicit policy, rls.test.sql)
drop policy if exists signup_sources_admin_read on public.signup_sources;
create policy signup_sources_admin_read on public.signup_sources for select to authenticated using ((select private.is_admin()));

-- ------------------------------------------------------------------ what is copied
-- Our schemas whole (public, private) plus the data Supabase keeps for us: auth (users, identities, sessions, …),
-- storage.buckets/objects (the file list; the files themselves live in Storage/R2), the migration history and cron jobs.
create or replace function private.backup_tables()
returns table (schema_name text, table_name text, rel oid)
language sql stable security definer set search_path = '' as $$
  select n.nspname::text, c.relname::text, c.oid
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
   where c.relkind in ('r', 'p')
     and (   n.nspname in ('public', 'private')
          or (n.nspname = 'auth' and c.relname <> 'schema_migrations')
          or (n.nspname = 'storage' and c.relname in ('buckets', 'objects'))
          or (n.nspname = 'supabase_migrations' and c.relname = 'schema_migrations')
          or (n.nspname = 'cron' and c.relname = 'job'))
   order by (n.nspname not in ('auth', 'storage', 'supabase_migrations', 'cron')), n.nspname, c.relname
$$;

create or replace function public.backup_catalog()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  r record;
  v_out jsonb := '[]';
  v_cols jsonb;
  v_pk text[];
  v_rows bigint;
begin
  for r in select * from private.backup_tables() loop
    -- ty: the column's type as SQL; j: json/jsonb, exported as text so JSON null and SQL NULL stay apart
    select coalesce(jsonb_agg(jsonb_build_object('n', a.attname, 'g', a.attgenerated <> '', 'i', a.attidentity <> '',
                                                 'ty', pg_catalog.format_type(a.atttypid, a.atttypmod),
                                                 'j', a.atttypid in ('pg_catalog.json'::regtype, 'pg_catalog.jsonb'::regtype)) order by a.attnum), '[]')
      into v_cols
      from pg_catalog.pg_attribute a
     where a.attrelid = r.rel and a.attnum > 0 and not a.attisdropped;
    select array_agg(a.attname::text order by array_position(i.indkey::int2[], a.attnum))
      into v_pk
      from pg_catalog.pg_index i
      join pg_catalog.pg_attribute a on a.attrelid = i.indrelid and a.attnum = any (i.indkey::int2[])
     where i.indrelid = r.rel and i.indisprimary;
    execute format('select count(*) from %I.%I', r.schema_name, r.table_name) into v_rows;
    v_out := v_out || jsonb_build_object('s', r.schema_name, 't', r.table_name, 'cols', v_cols, 'pk', coalesce(to_jsonb(v_pk), '[]'), 'rows', v_rows);
  end loop;
  -- every sequence of ours with its current value (invoice numbers among them), restored with setval()
  return jsonb_build_object('tables', v_out, 'server_version', current_setting('server_version'), 'at', now(),
    'sequences', coalesce((select jsonb_agg(jsonb_build_object('s', schemaname, 'n', sequencename, 'last', last_value) order by schemaname, sequencename)
                             from pg_catalog.pg_sequences where schemaname in ('public', 'private')), '[]'));
end $$;

-- One page of one table (only tables backup_catalog lists), ordered by its primary key.
create or replace function public.backup_rows(p_schema text, p_table text, p_offset integer, p_limit integer)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_rel oid;
  v_order text;
  v_cols text;
  v_out jsonb;
begin
  select rel into v_rel from private.backup_tables() where schema_name = p_schema and table_name = p_table;
  if v_rel is null then raise exception 'not a backup table: %.%', p_schema, p_table; end if;
  select string_agg(format('%I', a.attname), ', ' order by array_position(i.indkey::int2[], a.attnum))
    into v_order
    from pg_catalog.pg_index i
    join pg_catalog.pg_attribute a on a.attrelid = i.indrelid and a.attnum = any (i.indkey::int2[])
   where i.indrelid = v_rel and i.indisprimary;
  -- json/jsonb columns go out as text: to_jsonb() would turn both SQL NULL and JSON null into null
  select string_agg(case when a.atttypid in ('pg_catalog.json'::regtype, 'pg_catalog.jsonb'::regtype)
                         then format('%I::text as %I', a.attname, a.attname) else format('%I', a.attname) end, ', ' order by a.attnum)
    into v_cols
    from pg_catalog.pg_attribute a where a.attrelid = v_rel and a.attnum > 0 and not a.attisdropped;
  execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]'') from (select %s from %I.%I order by %s limit %s offset %s) x',
                 v_cols, p_schema, p_table, coalesce(v_order, 'ctid'), greatest(1, least(p_limit, 5000)), greatest(0, p_offset))
    into v_out;
  return v_out;
end $$;

-- The schema as SQL text, in three parts:
--   prelude  only for a bare Postgres (a restore test): roles, Supabase's schemas, the auth/storage tables and functions
--   schema   our schemas: extensions, types, sequences, tables, functions, defaults, constraints, indexes, triggers,
--            RLS and policies (storage policies too), realtime publication, grants
create or replace function public.backup_ddl()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  own text[] := array['public', 'private'];
  pre text[] := '{}';
  sch text[] := '{}';
  r record;
  v text;
begin
  -- ---------------------------------------------------------------- prelude (bare Postgres only)
  pre := pre || 'set check_function_bodies = off;'::text;
  pre := pre || $p$do $r$ begin
  if not exists (select 1 from pg_catalog.pg_roles where rolname = 'anon') then create role anon nologin noinherit; end if;
  if not exists (select 1 from pg_catalog.pg_roles where rolname = 'authenticated') then create role authenticated nologin noinherit; end if;
  if not exists (select 1 from pg_catalog.pg_roles where rolname = 'service_role') then create role service_role nologin noinherit bypassrls; end if;
end $r$;$p$::text;
  pre := pre || 'create schema if not exists auth; create schema if not exists storage; create schema if not exists extensions; create schema if not exists supabase_migrations; create schema if not exists cron;'::text;
  pre := pre || $p$do $r$ begin create publication supabase_realtime; exception when others then null; end $r$;$p$::text;
  -- enum types the copied auth/storage tables use
  for r in
    select distinct t.oid, tn.nspname, t.typname
      from private.backup_tables() b
      join pg_catalog.pg_attribute a on a.attrelid = b.rel and a.attnum > 0 and not a.attisdropped
      join pg_catalog.pg_type t0 on t0.oid = a.atttypid
      join pg_catalog.pg_type t on t.oid = case when t0.typelem <> 0 and t0.typcategory = 'A' then t0.typelem else t0.oid end
      join pg_catalog.pg_namespace tn on tn.oid = t.typnamespace
     where b.schema_name <> all (own) and t.typtype = 'e'
  loop
    select format('do $r$ begin create type %I.%I as enum (%s); exception when duplicate_object then null; end $r$;',
                  r.nspname, r.typname, string_agg(quote_literal(e.enumlabel), ', ' order by e.enumsortorder))
      into v from pg_catalog.pg_enum e where e.enumtypid = r.oid;
    pre := pre || v;
  end loop;
  -- the copied auth/storage/migration/cron tables: columns + primary key (enough to hold the data)
  for r in select * from private.backup_tables() where schema_name <> all (own) loop
    select format('create table if not exists %I.%I (%s%s);', r.schema_name, r.table_name,
             string_agg(format('%I %s%s%s', a.attname, pg_catalog.format_type(a.atttypid, a.atttypmod),
                               case when a.attgenerated = 's' then format(' generated always as (%s) stored', pg_catalog.pg_get_expr(d.adbin, d.adrelid)) else '' end,
                               case when a.attnotnull then ' not null' else '' end), ', ' order by a.attnum),
             coalesce((select ', ' || pg_catalog.pg_get_constraintdef(c.oid) from pg_catalog.pg_constraint c where c.conrelid = r.rel and c.contype = 'p'), ''))
      into v
      from pg_catalog.pg_attribute a
      left join pg_catalog.pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
     where a.attrelid = r.rel and a.attnum > 0 and not a.attisdropped;
    pre := pre || v;
  end loop;
  pre := pre || 'alter table storage.objects enable row level security;'::text;
  -- Supabase's own auth/storage functions (auth.uid(), storage.foldername(), …) that our policies and functions call
  for r in
    select p.oid from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
     where n.nspname in ('auth', 'storage') and p.prokind = 'f'
       and p.prolang in (select oid from pg_catalog.pg_language where lanname in ('sql', 'plpgsql'))
       and not exists (select 1 from pg_catalog.pg_depend d where d.classid = 'pg_catalog.pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e')
     order by n.nspname, p.proname
  loop
    pre := pre || (pg_catalog.pg_get_functiondef(r.oid) || ';');
  end loop;

  -- ---------------------------------------------------------------- schema
  sch := sch || 'set check_function_bodies = off;'::text;
  sch := sch || 'create schema if not exists private;'::text;
  for r in
    select e.extname, n.nspname from pg_catalog.pg_extension e join pg_catalog.pg_namespace n on n.oid = e.extnamespace
     where e.extname <> 'plpgsql' order by e.extname
  loop
    sch := sch || format('do $r$ begin create extension if not exists %I%s; exception when others then raise notice ''extension %s not installed: %%'', sqlerrm; end $r$;',
                         r.extname, case when r.nspname = 'pg_catalog' then '' else format(' with schema %I', r.nspname) end, r.extname);
  end loop;
  -- enum types
  for r in
    select t.oid, n.nspname, t.typname from pg_catalog.pg_type t join pg_catalog.pg_namespace n on n.oid = t.typnamespace
     where n.nspname = any (own) and t.typtype = 'e' order by t.oid
  loop
    select format('create type %I.%I as enum (%s);', r.nspname, r.typname, string_agg(quote_literal(e.enumlabel), ', ' order by e.enumsortorder))
      into v from pg_catalog.pg_enum e where e.enumtypid = r.oid;
    sch := sch || v;
  end loop;
  -- sequences that are not identity columns
  for r in
    select n.nspname, c.relname, s.* from pg_catalog.pg_class c
      join pg_catalog.pg_namespace n on n.oid = c.relnamespace
      join pg_catalog.pg_sequence s on s.seqrelid = c.oid
     where c.relkind = 'S' and n.nspname = any (own)
       and not exists (select 1 from pg_catalog.pg_depend d where d.objid = c.oid and d.classid = 'pg_catalog.pg_class'::regclass and d.deptype = 'i')
     order by c.oid
  loop
    sch := sch || format('create sequence %I.%I as %s increment by %s minvalue %s maxvalue %s start with %s cache %s%s;',
                         r.nspname, r.relname, pg_catalog.format_type(r.seqtypid, null), r.seqincrement, r.seqmin, r.seqmax, r.seqstart, r.seqcache,
                         case when r.seqcycle then ' cycle' else '' end);
  end loop;
  -- tables: columns only (defaults, constraints and indexes come after the functions they may call)
  for r in select * from private.backup_tables() where schema_name = any (own) loop
    select format('create table %I.%I (%s);', r.schema_name, r.table_name,
             coalesce(string_agg(format('%I %s%s%s', a.attname, pg_catalog.format_type(a.atttypid, a.atttypmod),
                               case when a.attgenerated = 's' then format(' generated always as (%s) stored', pg_catalog.pg_get_expr(d.adbin, d.adrelid))
                                    when a.attidentity = 'a' then ' generated always as identity'
                                    when a.attidentity = 'd' then ' generated by default as identity'
                                    else '' end,
                               case when a.attnotnull then ' not null' else '' end), ', ' order by a.attnum), ''))
      into v
      from pg_catalog.pg_attribute a
      left join pg_catalog.pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
     where a.attrelid = r.rel and a.attnum > 0 and not a.attisdropped;
    sch := sch || v;
  end loop;
  -- functions and procedures
  for r in
    select p.oid from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
     where n.nspname = any (own) and p.prokind in ('f', 'p')
       and not exists (select 1 from pg_catalog.pg_depend d where d.classid = 'pg_catalog.pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e')
     order by p.oid
  loop
    sch := sch || (pg_catalog.pg_get_functiondef(r.oid) || ';');
  end loop;
  -- column defaults
  for r in
    select n.nspname, c.relname, a.attname, pg_catalog.pg_get_expr(d.adbin, d.adrelid) as expr
      from pg_catalog.pg_attrdef d
      join pg_catalog.pg_attribute a on a.attrelid = d.adrelid and a.attnum = d.adnum
      join pg_catalog.pg_class c on c.oid = d.adrelid
      join pg_catalog.pg_namespace n on n.oid = c.relnamespace
     where n.nspname = any (own) and a.attgenerated = '' and c.relkind in ('r', 'p')
     order by c.oid, a.attnum
  loop
    sch := sch || format('alter table %I.%I alter column %I set default %s;', r.nspname, r.relname, r.attname, r.expr);
  end loop;
  -- serial sequences owned by their column
  for r in
    select sn.nspname as sn, s.relname as sr, tn.nspname as tn, t.relname as tr, a.attname
      from pg_catalog.pg_depend d
      join pg_catalog.pg_class s on s.oid = d.objid and s.relkind = 'S'
      join pg_catalog.pg_namespace sn on sn.oid = s.relnamespace
      join pg_catalog.pg_class t on t.oid = d.refobjid
      join pg_catalog.pg_namespace tn on tn.oid = t.relnamespace
      join pg_catalog.pg_attribute a on a.attrelid = t.oid and a.attnum = d.refobjsubid
     where d.deptype = 'a' and d.classid = 'pg_catalog.pg_class'::regclass and sn.nspname = any (own)
  loop
    sch := sch || format('alter sequence %I.%I owned by %I.%I.%I;', r.sn, r.sr, r.tn, r.tr, r.attname);
  end loop;
  -- constraints: primary keys, unique, checks, exclusions first, then foreign keys
  for r in
    select n.nspname, c.relname, k.conname, pg_catalog.pg_get_constraintdef(k.oid) as def
      from pg_catalog.pg_constraint k
      join pg_catalog.pg_class c on c.oid = k.conrelid
      join pg_catalog.pg_namespace n on n.oid = c.relnamespace
     where n.nspname = any (own) and k.contype in ('p', 'u', 'c', 'x') and k.conislocal
     order by (k.contype <> 'p'), k.oid
  loop
    sch := sch || format('alter table %I.%I add constraint %I %s;', r.nspname, r.relname, r.conname, r.def);
  end loop;
  for r in
    select n.nspname, c.relname, k.conname, pg_catalog.pg_get_constraintdef(k.oid) as def
      from pg_catalog.pg_constraint k
      join pg_catalog.pg_class c on c.oid = k.conrelid
      join pg_catalog.pg_namespace n on n.oid = c.relnamespace
     where n.nspname = any (own) and k.contype = 'f'
     order by k.oid
  loop
    sch := sch || format('alter table %I.%I add constraint %I %s;', r.nspname, r.relname, r.conname, r.def);
  end loop;
  -- indexes that no constraint created
  for r in
    select pg_catalog.pg_get_indexdef(i.indexrelid) as def
      from pg_catalog.pg_index i
      join pg_catalog.pg_class c on c.oid = i.indrelid
      join pg_catalog.pg_namespace n on n.oid = c.relnamespace
     where n.nspname = any (own) and c.relkind in ('r', 'p')
       and not exists (select 1 from pg_catalog.pg_constraint k where k.conindid = i.indexrelid and k.contype in ('p', 'u', 'x'))
     order by i.indexrelid
  loop
    sch := sch || (r.def || ';');
  end loop;
  -- triggers whose function is ours (on our tables, and ours on auth.users / storage.objects)
  for r in
    select t.oid, t.tgname, n.nspname, c.relname
      from pg_catalog.pg_trigger t
      join pg_catalog.pg_class c on c.oid = t.tgrelid
      join pg_catalog.pg_namespace n on n.oid = c.relnamespace
      join pg_catalog.pg_proc p on p.oid = t.tgfoid
      join pg_catalog.pg_namespace pn on pn.oid = p.pronamespace
     where not t.tgisinternal and pn.nspname = any (own)
     order by t.oid
  loop
    sch := sch || format('drop trigger if exists %I on %I.%I;', r.tgname, r.nspname, r.relname) || (pg_catalog.pg_get_triggerdef(r.oid) || ';');
  end loop;
  -- row level security
  for r in
    select n.nspname, c.relname, c.relrowsecurity, c.relforcerowsecurity
      from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace
     where n.nspname = any (own) and c.relkind in ('r', 'p') and c.relrowsecurity
     order by c.oid
  loop
    sch := sch || format('alter table %I.%I enable row level security;', r.nspname, r.relname);
    if r.relforcerowsecurity then sch := sch || format('alter table %I.%I force row level security;', r.nspname, r.relname); end if;
  end loop;
  -- policies (ours and the ones on storage.objects / storage.buckets)
  for r in
    select n.nspname, c.relname, p.polname, p.polpermissive, p.polcmd, p.polroles,
           pg_catalog.pg_get_expr(p.polqual, p.polrelid) as qual, pg_catalog.pg_get_expr(p.polwithcheck, p.polrelid) as chk
      from pg_catalog.pg_policy p
      join pg_catalog.pg_class c on c.oid = p.polrelid
      join pg_catalog.pg_namespace n on n.oid = c.relnamespace
     where n.nspname = any (own) or (n.nspname = 'storage' and c.relname in ('objects', 'buckets'))
     order by p.oid
  loop
    sch := sch || format('drop policy if exists %I on %I.%I;', r.polname, r.nspname, r.relname)
               || format('create policy %I on %I.%I as %s for %s to %s%s%s;', r.polname, r.nspname, r.relname,
                         case when r.polpermissive then 'permissive' else 'restrictive' end,
                         case r.polcmd when 'r' then 'select' when 'a' then 'insert' when 'w' then 'update' when 'd' then 'delete' else 'all' end,
                         (select string_agg(case when x = 0 then 'public' else format('%I', (select rolname from pg_catalog.pg_roles where oid = x)) end, ', ')
                            from unnest(r.polroles) x),
                         case when r.qual is not null then format(' using (%s)', r.qual) else '' end,
                         case when r.chk is not null then format(' with check (%s)', r.chk) else '' end);
  end loop;
  -- realtime publication
  for r in select schemaname, tablename from pg_catalog.pg_publication_tables where pubname = 'supabase_realtime' and schemaname = any (own) loop
    sch := sch || format('do $r$ begin alter publication supabase_realtime add table %I.%I; exception when others then raise notice ''publication: %%'', sqlerrm; end $r$;', r.schemaname, r.tablename);
  end loop;
  -- grants to the API roles (anon, authenticated, service_role, public)
  for r in
    select n.nspname, n.nspacl from pg_catalog.pg_namespace n where n.nspname = any (own) and n.nspacl is not null
  loop
    for v in
      select format('grant %s on schema %I to %s;', a.privilege_type, r.nspname, case when a.grantee = 0 then 'public' else format('%I', g.rolname) end)
        from aclexplode(r.nspacl) a left join pg_catalog.pg_roles g on g.oid = a.grantee
       where a.grantee = 0 or g.rolname in ('anon', 'authenticated', 'service_role')
    loop sch := sch || v; end loop;
  end loop;
  for r in
    select n.nspname, c.relname, c.relkind, c.relacl
      from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace
     where n.nspname = any (own) and c.relkind in ('r', 'p', 'S') and c.relacl is not null
     order by c.oid
  loop
    sch := sch || format('revoke all on %s %I.%I from public, anon, authenticated, service_role;', case when r.relkind = 'S' then 'sequence' else 'table' end, r.nspname, r.relname);
    for v in
      select format('grant %s on %s %I.%I to %s;', string_agg(a.privilege_type, ', '), case when r.relkind = 'S' then 'sequence' else 'table' end, r.nspname, r.relname,
                    case when a.grantee = 0 then 'public' else format('%I', g.rolname) end)
        from aclexplode(r.relacl) a left join pg_catalog.pg_roles g on g.oid = a.grantee
       where a.grantee = 0 or g.rolname in ('anon', 'authenticated', 'service_role')
       group by a.grantee, g.rolname
    loop sch := sch || v; end loop;
  end loop;
  for r in
    select n.nspname, p.proname, p.prokind, pg_catalog.pg_get_function_identity_arguments(p.oid) as args, p.proacl
      from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
     where n.nspname = any (own) and p.prokind in ('f', 'p') and p.proacl is not null
       and not exists (select 1 from pg_catalog.pg_depend d where d.classid = 'pg_catalog.pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e')
     order by p.oid
  loop
    sch := sch || format('revoke all on %s %I.%I(%s) from public, anon, authenticated, service_role;', case when r.prokind = 'p' then 'procedure' else 'function' end, r.nspname, r.proname, r.args);
    for v in
      select format('grant execute on %s %I.%I(%s) to %s;', case when r.prokind = 'p' then 'procedure' else 'function' end, r.nspname, r.proname, r.args,
                    case when a.grantee = 0 then 'public' else format('%I', g.rolname) end)
        from aclexplode(r.proacl) a left join pg_catalog.pg_roles g on g.oid = a.grantee
       where a.privilege_type = 'EXECUTE' and (a.grantee = 0 or g.rolname in ('anon', 'authenticated', 'service_role'))
    loop sch := sch || v; end loop;
  end loop;

  return jsonb_build_object('prelude', array_to_string(pre, E'\n'), 'schema', array_to_string(sch, E'\n'));
end $$;

-- ------------------------------------------------------------------ Supabase usage (Free plan limits)
-- What the database itself can measure. Egress is NOT here: Supabase only reports it in the dashboard / Management API.
create or replace function public.ops_usage_snapshot()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v jsonb;
  v_rt integer := null;
begin
  begin
    execute 'select count(distinct subscription_id)::int from realtime.subscription' into v_rt;
  exception when others then v_rt := null;
  end;
  select jsonb_build_object(
    'at', now(),
    'db_bytes', pg_catalog.pg_database_size(current_database()),
    'storage_bytes', coalesce((select sum(coalesce((o.metadata ->> 'size')::bigint, 0)) from storage.objects o), 0),
    'storage_by_bucket', coalesce((select jsonb_object_agg(bucket_id, b) from (select o.bucket_id, sum(coalesce((o.metadata ->> 'size')::bigint, 0)) b from storage.objects o group by 1) s), '{}'),
    'db_connections', (select count(*) from pg_catalog.pg_stat_activity where datname = current_database()),
    'max_connections', current_setting('max_connections')::int,
    'realtime_subscriptions', v_rt,
    'mau', (select count(*) from auth.users u where u.last_sign_in_at >= date_trunc('month', now())),
    'users', (select count(*) from auth.users)
  ) into v;
  return v;
end $$;

-- Takes a sample (at most one per 10 minutes) and returns it with this month's peaks.
create or replace function public.ops_record_usage()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v jsonb := public.ops_usage_snapshot();
  v_peak jsonb;
begin
  if not exists (select 1 from public.ops_usage_samples where taken_at > now() - interval '10 minutes') then
    insert into public.ops_usage_samples (taken_at, data) values (now(), v) on conflict do nothing;
  end if;
  delete from public.ops_usage_samples where taken_at < now() - interval '100 days';
  select jsonb_build_object(
           'db_connections', max((data ->> 'db_connections')::int),
           'realtime_subscriptions', max((data ->> 'realtime_subscriptions')::int),
           'samples', count(*))
    into v_peak
    from public.ops_usage_samples where taken_at >= date_trunc('month', now());
  return v || jsonb_build_object('peak', v_peak);
end $$;

revoke all on function private.backup_tables() from public, anon, authenticated;
revoke all on function public.backup_catalog() from public, anon, authenticated;
revoke all on function public.backup_rows(text, text, integer, integer) from public, anon, authenticated;
revoke all on function public.backup_ddl() from public, anon, authenticated;
revoke all on function public.ops_usage_snapshot() from public, anon, authenticated;
revoke all on function public.ops_record_usage() from public, anon, authenticated;
grant execute on function public.backup_catalog() to service_role;
grant execute on function public.backup_rows(text, text, integer, integer) to service_role;
grant execute on function public.backup_ddl() to service_role;
grant execute on function public.ops_usage_snapshot() to service_role;
grant execute on function public.ops_record_usage() to service_role;

insert into public.feature_flags (key, description, enabled, rollout_pct) values
  ('ops.daily_db_backup', 'The site backs up the whole database every night to R2 (encrypted, newest 14 kept, each copy restore-tested). OFF until the first manual backup restored', false, 100),
  ('ops.usage_alerts', 'Alert the admins (panel + email) when Supabase usage passes 70% of a Free plan limit', true, 100)
on conflict (key) do nothing;
