-- Product Ad («إعلان منتج»): up to 5 product photos → the director writes 7 shots → each shot is a first frame
-- (Nano Banana 3) then image-to-video, plus ad music → the server joins them (ffmpeg) into 9:16, 1:1 and 16:9.
-- Every paid step is a normal generation (server price, atomic hold, automatic refund on failure);
-- this table only keeps the plan and the links. Users read their own rows; writes go through the server.
create table if not exists public.product_ads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  brief text not null default '' check (char_length(brief) <= 1000),
  locale text not null default 'ar' check (locale in ('ar', 'en')),
  tier text not null default 'standard' check (tier in ('standard', 'pro')),
  aspect text not null default '9:16' check (aspect in ('9:16', '1:1', '16:9')),
  status text not null default 'draft' check (status in ('draft', 'running', 'composing', 'done', 'failed', 'canceled')),
  product_asset_ids uuid[] not null default '{}' check (cardinality(product_asset_ids) <= 5),
  shots jsonb not null default '[]'::jsonb check (jsonb_typeof(shots) = 'array'),
  music jsonb not null default '{}'::jsonb,
  endcard_asset_id uuid references public.assets(id) on delete set null,
  quote integer not null default 0 check (quote >= 0),
  watermark boolean not null default true,
  outputs jsonb not null default '{}'::jsonb,
  error text check (error is null or char_length(error) <= 500),
  compose_started_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists product_ads_user_idx on public.product_ads (user_id, created_at desc);
create index if not exists product_ads_active_idx on public.product_ads (status) where status in ('running', 'composing');

alter table public.product_ads enable row level security;
drop policy if exists product_ads_read on public.product_ads;
create policy product_ads_read on public.product_ads for select using (user_id = (select auth.uid()) or (select private.is_admin()));
revoke insert, update, delete on public.product_ads from anon, authenticated;

insert into public.feature_flags(key, description, enabled, rollout_pct)
values ('apps.product_ad', 'Apps: Product Ad (7 shots + music + server compose); admins before a real staging run', false, 0)
on conflict (key) do nothing;

-- short lease: only one server call moves a running ad at a time (no paid step can start twice)
alter table public.product_ads add column if not exists advancing_until timestamptz;
