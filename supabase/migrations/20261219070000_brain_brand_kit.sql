-- «المخ الواحد» (flags brain.*, off by default): one brand kit per user, owner-only (RLS).
create table if not exists public.brand_kits (
  user_id        uuid primary key references auth.users(id) on delete cascade,
  name           text not null default '' check (char_length(name) <= 60),
  logo_asset_id  uuid references public.assets(id) on delete set null,
  colors         text[] not null default '{}' check (cardinality(colors) <= 6 and array_to_string(colors, ',') ~ '^(#[0-9a-fA-F]{6}(,#[0-9a-fA-F]{6})*)?$'),
  heading_font   text check (heading_font is null or heading_font ~ '^[a-z0-9-]{2,40}$'),
  body_font      text check (body_font is null or body_font ~ '^[a-z0-9-]{2,40}$'),
  tone           text not null default '' check (char_length(tone) <= 300),
  use_in_prompts boolean not null default true,
  updated_at     timestamptz not null default now()
);
alter table public.brand_kits enable row level security;
create policy brand_kits_read_own   on public.brand_kits for select using (user_id = (select auth.uid()));
create policy brand_kits_insert_own on public.brand_kits for insert with check (user_id = (select auth.uid()));
create policy brand_kits_update_own on public.brand_kits for update using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy brand_kits_delete_own on public.brand_kits for delete using (user_id = (select auth.uid()));
