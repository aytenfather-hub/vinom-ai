-- Owner request (Dec 2026): open the film phase-1 switches for one test account on staging only, without making it
-- an admin, and cap what that account may spend there. Additive: two new tables, nothing else changes.

-- a switch that is off for everyone can be on for these users; `site` limits the row to one site (its host, e.g. the
-- staging host), null = every site. Read by the server (service role) only.
create table if not exists public.feature_flag_users (
  flag_key text not null references public.feature_flags(key) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  site text,
  note text,
  created_at timestamptz not null default now()
);
create unique index if not exists feature_flag_users_uniq on public.feature_flag_users (flag_key, user_id, coalesce(site, ''));
alter table public.feature_flag_users enable row level security;
-- no policies: only the service role (server) reads or writes it
revoke all on public.feature_flag_users from anon, authenticated;

-- the most credits a user may spend on one site from `since` on (generations that were not refunded); null site = all
create table if not exists public.user_spend_caps (
  user_id uuid not null references auth.users(id) on delete cascade,
  site text,
  cap_credits integer not null check (cap_credits >= 0),
  since timestamptz not null default now(),
  note text,
  created_at timestamptz not null default now()
);
create unique index if not exists user_spend_caps_uniq on public.user_spend_caps (user_id, coalesce(site, ''));
alter table public.user_spend_caps enable row level security;
revoke all on public.user_spend_caps from anon, authenticated;
