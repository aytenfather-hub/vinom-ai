-- Where each new account came from (first touch: UTM tags or the referring site). Additive only.
-- Short cleaned labels only (no full URL, no query string). Removed with the account (on delete cascade).
create table if not exists public.signup_sources (
  user_id uuid primary key references auth.users (id) on delete cascade,
  source text not null check (char_length(source) between 1 and 64),
  medium text check (char_length(medium) <= 64),
  campaign text check (char_length(campaign) <= 64),
  content text check (char_length(content) <= 64),
  term text check (char_length(term) <= 64),
  referrer_host text check (char_length(referrer_host) <= 120),
  landing_path text check (char_length(landing_path) <= 120),
  method text not null check (method in ('email', 'google', 'apple')),
  created_at timestamptz not null default now()
);
create index if not exists signup_sources_created_idx on public.signup_sources (created_at desc);
create index if not exists signup_sources_source_idx on public.signup_sources (source, created_at desc);

-- server only (service role); no policy = no access for anon/authenticated
alter table public.signup_sources enable row level security;
revoke all on public.signup_sources from anon, authenticated;
