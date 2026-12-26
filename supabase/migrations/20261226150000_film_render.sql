-- Film phase 2, part 1 (owner approved, Dec 2026): join a film on the server into one MP4 with a title and an end
-- card drawn by our code, checked before the customer gets it. Free (no credits). Additive: one switch, one table.

insert into public.feature_flags (key, description, enabled, rollout_pct) values
  ('film.edit', 'Film Studio: join the film on the server (title and end card drawn by code, scene fades, automatic checks); free, up to 60 s', false, 0)
on conflict (key) do nothing;

-- one row per «join the film» request; the server (service role) writes, the owner may read their own rows
create table if not exists public.film_renders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  status text not null default 'queued' check (status in ('queued', 'composing', 'done', 'failed')),
  stage text,
  progress integer not null default 0 check (progress between 0 and 100),
  options jsonb not null default '{}'::jsonb,
  -- an error code the page turns into a clear message, plus a short detail (e.g. which shot)
  error text,
  detail text,
  asset_id uuid references public.assets(id) on delete set null,
  duration_sec numeric,
  width integer,
  height integer,
  checks jsonb,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists film_renders_project_idx on public.film_renders (project_id, created_at desc);
create index if not exists film_renders_user_active_idx on public.film_renders (user_id) where status in ('queued', 'composing');
alter table public.film_renders enable row level security;
revoke all on public.film_renders from anon;
revoke insert, update, delete on public.film_renders from authenticated;
drop policy if exists film_renders_owner_read on public.film_renders;
create policy film_renders_owner_read on public.film_renders for select to authenticated using (user_id = (select auth.uid()));
