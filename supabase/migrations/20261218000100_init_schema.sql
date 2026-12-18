-- =====================================================================================
-- VINOM AI — 0001 initial schema (from docs/schema.sql, hardened for Supabase).
--
-- Security model
--   * Every user-owned row has user_id → auth.users(id). RLS is ENABLED on every table.
--   * Users read/write only their own rows; public rows (published generations, public profiles)
--     are readable by anyone. Privileged writes go through the service role (server only).
--   * Credits are NEVER written by the client. wallets / credit_ledger / credit_holds have no write
--     policies: all mutations go through SECURITY DEFINER functions that only the service role may
--     execute, with a cost the SERVER computed from pricing_rules (the browser never sends cost).
--   * Credit functions are atomic: one UPDATE ... WHERE balance >= amount per call (row lock).
--   * Columns a user may change are whitelisted with column-level GRANTs (role/status/owner/cost
--     can never be changed from the client, whatever the policy says).
--
-- Rules: never edit this file after it is applied. Every change is a new migration.
-- =====================================================================================

-- ------------------------------------------------------------------ helpers
create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end $$;

-- ------------------------------------------------------------------ enums
create type public.user_role as enum ('user', 'admin');
create type public.user_status as enum ('active', 'suspended', 'banned', 'deleted');
create type public.plan_id as enum ('free', 'basic', 'pro', 'ultimate', 'business');
create type public.billing_interval as enum ('month', 'year');
create type public.sub_status as enum ('active', 'trialing', 'past_due', 'canceled');
create type public.ledger_kind as enum ('purchase', 'subscription', 'spend', 'refund', 'referral', 'admin_adjust', 'bonus', 'daily_grant');
create type public.ledger_status as enum ('pending', 'settled', 'reversed');
create type public.hold_status as enum ('held', 'captured', 'released');
create type public.media_kind as enum ('image', 'video', 'audio');
create type public.gen_status as enum ('queued', 'running', 'succeeded', 'failed', 'canceled');
create type public.project_kind as enum ('general', 'marketing', 'film');
create type public.member_role as enum ('owner', 'edit', 'view');
create type public.character_status as enum ('training', 'ready', 'failed');

-- ------------------------------------------------------------------ users & profiles
-- auth.users is managed by Supabase Auth. profiles holds public + app data.
create table public.profiles (
  user_id      uuid primary key references auth.users(id) on delete cascade,
  username     text unique not null check (username ~ '^[a-z0-9._]{3,24}$'),
  display_name text not null default '' check (char_length(display_name) <= 60),
  bio          text not null default '' check (char_length(bio) <= 280),
  avatar_path  text,                              -- avatars bucket: {user_id}/...
  links        jsonb not null default '[]',
  is_public    boolean not null default true,
  role         public.user_role not null default 'user',
  status       public.user_status not null default 'active',
  locale       text not null default 'en' check (locale in ('en', 'ar')),
  preferences  jsonb not null default '{}',     -- defaults, notifications, appearance, privacy, low_credit_threshold
  onboarded_at timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create trigger profiles_touch before update on public.profiles for each row execute function public.touch_updated_at();

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.user_id = auth.uid() and p.role = 'admin' and p.status = 'active');
$$;

alter table public.profiles enable row level security;
create policy profiles_read on public.profiles for select
  using (is_public or user_id = auth.uid() or public.is_admin());
create policy profiles_update_own on public.profiles for update
  using (user_id = auth.uid()) with check (user_id = auth.uid());
-- role / status / user_id are not in the grant: users cannot promote, unban or re-own themselves.
revoke insert, update, delete on public.profiles from anon, authenticated;
grant update (username, display_name, bio, avatar_path, links, is_public, locale, preferences, onboarded_at)
  on public.profiles to authenticated;

-- ------------------------------------------------------------------ plans & subscriptions
create table public.plans (
  id                 public.plan_id primary key,
  name               jsonb not null,             -- {en, ar}
  tagline            jsonb not null default '{}',
  price_month_usd    numeric(10,2) not null,
  price_year_usd     numeric(10,2) not null,     -- per month, billed yearly
  monthly_credits    int not null,
  daily_free_credits int not null default 0,
  concurrency        int not null,
  max_resolution     text not null,
  boost_included     boolean not null default false,
  watermark          boolean not null default false,
  commercial_use     boolean not null default true,
  seats              int not null default 1,
  stripe_price_month text,                       -- Stripe price ids (test or live, per environment)
  stripe_price_year  text,
  features           jsonb not null default '{}',
  sort               int not null default 0
);
alter table public.plans enable row level security;
create policy plans_read on public.plans for select using (true);

create table public.subscriptions (
  id                     uuid primary key default gen_random_uuid(),
  user_id                uuid not null unique references auth.users(id) on delete cascade,
  plan_id                public.plan_id not null references public.plans(id),
  interval               public.billing_interval not null default 'month',
  status                 public.sub_status not null default 'active',
  current_period_end     timestamptz not null,
  cancel_at_period_end   boolean not null default false,
  extra_concurrency      int not null default 0,
  stripe_customer_id     text,
  stripe_subscription_id text unique,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);
create trigger subscriptions_touch before update on public.subscriptions for each row execute function public.touch_updated_at();
alter table public.subscriptions enable row level security;
create policy subs_read_own on public.subscriptions for select using (user_id = auth.uid() or public.is_admin());
-- writes: server (Stripe webhook) via service role only

-- ------------------------------------------------------------------ credits
create table public.wallets (
  user_id          uuid primary key references auth.users(id) on delete cascade,
  balance          int not null default 0 check (balance >= 0),
  held             int not null default 0 check (held >= 0),
  lifetime_spent   int not null default 0,
  last_daily_grant date,
  updated_at       timestamptz not null default now()
);
alter table public.wallets enable row level security;
create policy wallets_read_own on public.wallets for select using (user_id = auth.uid() or public.is_admin());

create table public.credit_holds (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  generation_id uuid not null unique,
  amount        int not null check (amount > 0),
  status        public.hold_status not null default 'held',
  created_at    timestamptz not null default now(),
  settled_at    timestamptz
);
create index credit_holds_held_idx on public.credit_holds (created_at) where status = 'held';
alter table public.credit_holds enable row level security;
create policy holds_read_own on public.credit_holds for select using (user_id = auth.uid() or public.is_admin());

create table public.credit_ledger (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  kind          public.ledger_kind not null,
  amount        int not null,                  -- signed
  balance_after int not null,
  status        public.ledger_status not null default 'settled',
  description   text not null,
  ref           text,                          -- generation id / stripe event / referral id
  actor_id      uuid references auth.users(id) on delete set null, -- admin for admin_adjust
  created_at    timestamptz not null default now()
);
create index credit_ledger_user_idx on public.credit_ledger (user_id, created_at desc);
create index credit_ledger_ref_idx on public.credit_ledger (ref);
create unique index credit_ledger_refund_once on public.credit_ledger (ref) where kind = 'refund';
-- a Stripe payment / renewal can credit only once, even if the webhook is delivered twice
create unique index credit_ledger_purchase_once on public.credit_ledger (kind, ref)
  where kind in ('purchase', 'subscription', 'referral') and ref is not null;
alter table public.credit_ledger enable row level security;
create policy ledger_read_own on public.credit_ledger for select using (user_id = auth.uid() or public.is_admin());

-- ------------------------------------------------------------------ providers, models, pricing
create table public.providers (
  id         text primary key,                 -- 'mock', 'fal', 'anthropic' ...
  name       text not null,
  enabled    boolean not null default true,
  config     jsonb not null default '{}'       -- non-secret config only; secrets live in env
);
alter table public.providers enable row level security;
create policy providers_admin on public.providers for all using (public.is_admin()) with check (public.is_admin());

create table public.models (
  slug           text primary key,
  kind           public.media_kind not null,
  name           text not null,
  provider_id    text not null references public.providers(id),
  provider_model text,                          -- the provider's endpoint / model id
  enabled        boolean not null default true,
  coming_soon    boolean not null default false,
  tags           text[] not null default '{}',
  sort           int not null default 0,
  meta           jsonb not null default '{}'    -- bilingual name/description, capabilities
);
alter table public.models enable row level security;
create policy models_read on public.models for select using (true);
create policy models_admin on public.models for all using (public.is_admin()) with check (public.is_admin());

-- Central price table (= config/pricing.ts). The server computes cost from these rows only.
create table public.pricing_rules (
  id                     uuid primary key default gen_random_uuid(),
  tool                   text not null,          -- 'video.create', 'edit.image', ...
  model_slug             text references public.models(slug) on delete cascade,
  unit                   text not null,          -- image | second | 100chars | 10seconds | clip | job
  credits_per_unit       numeric(10,3) not null check (credits_per_unit > 0),
  provider_usd_per_unit  numeric(10,5) not null default 0,
  multipliers            jsonb not null default '{}',
  active                 boolean not null default true,
  updated_at             timestamptz not null default now(),
  unique nulls not distinct (tool, model_slug)
);
create trigger pricing_rules_touch before update on public.pricing_rules for each row execute function public.touch_updated_at();
alter table public.pricing_rules enable row level security;
create policy pricing_read on public.pricing_rules for select using (true);
create policy pricing_admin on public.pricing_rules for all using (public.is_admin()) with check (public.is_admin());

-- ------------------------------------------------------------------ presets
create table public.preset_categories (
  id    text primary key,
  name  jsonb not null,                         -- {en, ar}
  sort  int not null default 0
);
alter table public.preset_categories enable row level security;
create policy preset_cat_read on public.preset_categories for select using (true);
create policy preset_cat_admin on public.preset_categories for all using (public.is_admin()) with check (public.is_admin());

create table public.presets (
  slug          text primary key,
  category_id   text not null references public.preset_categories(id),
  kind          public.media_kind not null,
  name          jsonb not null,
  description   jsonb not null default '{}',
  hidden_prompt text not null,                  -- appended server-side, never sent to the browser
  models        text[] not null default '{}',   -- empty = every model of this kind
  preview_path  text,
  popularity    int not null default 0,
  is_new        boolean not null default false,
  enabled       boolean not null default true,
  featured      boolean not null default false,
  sort          int not null default 0
);
alter table public.presets enable row level security;
create policy presets_read on public.presets for select using (enabled or public.is_admin());
create policy presets_admin on public.presets for all using (public.is_admin()) with check (public.is_admin());
-- the hidden prompt is server-only: clients get every other column
revoke select on public.presets from anon, authenticated;
grant select (slug, category_id, kind, name, description, models, preview_path, popularity, is_new, enabled, featured, sort)
  on public.presets to anon, authenticated;

-- ------------------------------------------------------------------ projects
create table public.projects (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,  -- owner
  name        text not null check (char_length(name) between 1 and 120),
  kind        public.project_kind not null default 'general',
  description text,
  cover_path  text,
  data        jsonb not null default '{}',     -- studio state (scenes, shots, ad editor ...)
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index projects_user_idx on public.projects (user_id, updated_at desc);
create trigger projects_touch before update on public.projects for each row execute function public.touch_updated_at();

create table public.project_members (
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id    uuid references auth.users(id) on delete cascade,
  email      text not null check (email = lower(email)),
  role       public.member_role not null default 'view' check (role <> 'owner'),
  accepted   boolean not null default false,
  invited_at timestamptz not null default now(),
  primary key (project_id, email)
);
create index project_members_user_idx on public.project_members (user_id);

create or replace function public.project_role(p uuid) returns public.member_role
language sql stable security definer set search_path = '' as $$
  select case when exists (select 1 from public.projects where id = p and user_id = auth.uid()) then 'owner'::public.member_role
              else (select role from public.project_members where project_id = p and user_id = auth.uid() and accepted) end;
$$;

alter table public.projects enable row level security;
create policy projects_read on public.projects for select using (public.project_role(id) is not null or public.is_admin());
create policy projects_insert on public.projects for insert with check (user_id = auth.uid());
create policy projects_update on public.projects for update
  using (public.project_role(id) in ('owner', 'edit')) with check (public.project_role(id) in ('owner', 'edit'));
create policy projects_delete on public.projects for delete using (user_id = auth.uid());
-- user_id (owner) is not updatable from the client: an editor can never take ownership.
revoke update on public.projects from anon, authenticated;
grant update (name, kind, description, cover_path, data) on public.projects to authenticated;

alter table public.project_members enable row level security;
create policy members_read on public.project_members for select
  using (public.project_role(project_id) is not null or user_id = auth.uid());
create policy members_owner_write on public.project_members for all
  using (public.project_role(project_id) = 'owner') with check (public.project_role(project_id) = 'owner');

-- ------------------------------------------------------------------ generations, assets, folders
create table public.generations (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users(id) on delete cascade,
  project_id      uuid references public.projects(id) on delete set null,
  tool            text not null,
  model_slug      text references public.models(slug) on delete set null,
  prompt          text not null default '',
  negative_prompt text,
  params          jsonb not null default '{}',
  inputs          jsonb not null default '[]',
  cost            int not null check (cost >= 0),  -- written by the server from pricing_rules
  provider_usd    numeric(10,5) not null default 0,
  status          public.gen_status not null default 'queued',
  progress        int not null default 0 check (progress between 0 and 100),
  provider_id     text references public.providers(id),
  external_id     text,
  outputs         jsonb not null default '[]',
  error           text,
  refunded        boolean not null default false,
  favorite        boolean not null default false,
  published       boolean not null default false,   -- opt-in: private by default
  likes_count     int not null default 0,
  created_at      timestamptz not null default now(),
  started_at      timestamptz,
  finished_at     timestamptz,
  deleted_at      timestamptz
);
create index generations_user_idx on public.generations (user_id, created_at desc);
create index generations_public_idx on public.generations (created_at desc) where published and deleted_at is null;
create index generations_active_idx on public.generations (status, created_at) where status in ('queued', 'running');
create unique index generations_external_idx on public.generations (provider_id, external_id) where external_id is not null;
alter table public.generations enable row level security;
create policy gens_read on public.generations for select
  using (user_id = auth.uid() or (published and deleted_at is null) or public.is_admin()
         or (project_id is not null and public.project_role(project_id) is not null));
-- users may only toggle favorite / published / soft-delete their own rows; cost/status/outputs are server-written
create policy gens_update_own on public.generations for update using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke insert, update, delete on public.generations from anon, authenticated;
grant update (favorite, published, deleted_at) on public.generations to authenticated;
-- inserts happen only through the server (service role) after reserve_credits succeeds

create table public.folders (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 80),
  parent_id  uuid references public.folders(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.folders enable row level security;
create policy folders_own on public.folders for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create table public.assets (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  kind          public.media_kind not null,
  source        text not null check (source in ('generation', 'upload')),
  generation_id uuid references public.generations(id) on delete set null,
  folder_id     uuid references public.folders(id) on delete set null,
  name          text not null check (char_length(name) between 1 and 200),
  storage_path  text not null,                 -- bucket-relative path: {user_id}/...
  thumb_path    text,
  mime_type     text,
  width int, height int, duration_sec numeric(8,2), size_bytes bigint,
  favorite      boolean not null default false,
  created_at    timestamptz not null default now(),
  trashed_at    timestamptz                    -- purged after 30 days by a scheduled job
);
create index assets_user_idx on public.assets (user_id, created_at desc);
alter table public.assets enable row level security;
create policy assets_read on public.assets for select using (user_id = auth.uid() or public.is_admin());
create policy assets_update_own on public.assets for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy assets_delete_own on public.assets for delete using (user_id = auth.uid());
-- uploads are registered by the server after the file's magic bytes are verified
revoke insert, update on public.assets from anon, authenticated;
grant update (folder_id, name, favorite, trashed_at) on public.assets to authenticated;
-- a folder must belong to the same user
create or replace function public.check_asset_folder() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.folder_id is not null and not exists (select 1 from public.folders where id = new.folder_id and user_id = new.user_id) then
    raise exception 'folder does not belong to user';
  end if;
  return new;
end $$;
create trigger assets_folder_owner before insert or update on public.assets for each row execute function public.check_asset_folder();

-- ------------------------------------------------------------------ characters
create table public.characters (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  name          text not null check (char_length(name) between 1 and 60),
  handle        text not null check (handle ~ '^[a-z0-9_]{2,24}$'),
  description   text,
  status        public.character_status not null default 'training',
  generation_id uuid references public.generations(id) on delete set null,  -- the training job (credits)
  consent_at    timestamptz not null,                     -- explicit likeness consent is mandatory
  cover_path    text,
  created_at    timestamptz not null default now(),
  unique (user_id, handle)
);
alter table public.characters enable row level security;
create policy characters_read on public.characters for select using (user_id = auth.uid() or public.is_admin());
create policy characters_update_own on public.characters for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy characters_delete_own on public.characters for delete using (user_id = auth.uid());
-- created by the server (it starts a paid training job)
revoke insert, update on public.characters from anon, authenticated;
grant update (name, description) on public.characters to authenticated;

create table public.character_images (
  id           uuid primary key default gen_random_uuid(),
  character_id uuid not null references public.characters(id) on delete cascade,
  user_id      uuid not null references auth.users(id) on delete cascade,
  storage_path text not null,
  created_at   timestamptz not null default now()
);
alter table public.character_images enable row level security;
create policy character_images_read on public.character_images for select using (user_id = auth.uid());
create policy character_images_delete on public.character_images for delete using (user_id = auth.uid());
revoke insert, update on public.character_images from anon, authenticated;

-- ------------------------------------------------------------------ community
create table public.likes (
  user_id       uuid not null references auth.users(id) on delete cascade,
  generation_id uuid not null references public.generations(id) on delete cascade,
  created_at    timestamptz not null default now(),
  primary key (user_id, generation_id)
);
create index likes_generation_idx on public.likes (generation_id);
alter table public.likes enable row level security;
create policy likes_read on public.likes for select using (true);
create policy likes_own on public.likes for insert with check (user_id = auth.uid()
  and exists (select 1 from public.generations g where g.id = generation_id and g.published and g.deleted_at is null));
create policy likes_delete_own on public.likes for delete using (user_id = auth.uid());

create or replace function public.sync_likes_count() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    update public.generations set likes_count = likes_count + 1 where id = new.generation_id;
  else
    update public.generations set likes_count = greatest(0, likes_count - 1) where id = old.generation_id;
  end if;
  return null;
end $$;
create trigger likes_count_sync after insert or delete on public.likes for each row execute function public.sync_likes_count();

create table public.follows (
  follower_id uuid not null references auth.users(id) on delete cascade,
  followee_id uuid not null references auth.users(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);
create index follows_followee_idx on public.follows (followee_id);
alter table public.follows enable row level security;
create policy follows_read on public.follows for select using (true);
create policy follows_own on public.follows for insert with check (follower_id = auth.uid());
create policy follows_delete_own on public.follows for delete using (follower_id = auth.uid());

create table public.comments (
  id            uuid primary key default gen_random_uuid(),
  generation_id uuid not null references public.generations(id) on delete cascade,
  user_id       uuid not null references auth.users(id) on delete cascade,
  body          text not null check (char_length(body) between 1 and 1000),
  created_at    timestamptz not null default now(),
  hidden        boolean not null default false
);
create index comments_generation_idx on public.comments (generation_id, created_at);
alter table public.comments enable row level security;
create policy comments_read on public.comments for select using (not hidden or user_id = auth.uid() or public.is_admin());
create policy comments_insert on public.comments for insert with check (user_id = auth.uid()
  and exists (select 1 from public.generations g where g.id = generation_id and g.published and g.deleted_at is null));
create policy comments_delete on public.comments for delete using (user_id = auth.uid() or public.is_admin());
revoke update on public.comments from anon, authenticated;

create table public.reports (
  id             uuid primary key default gen_random_uuid(),
  reporter_id    uuid references auth.users(id) on delete set null,
  generation_id  uuid references public.generations(id) on delete cascade,
  target_user_id uuid references auth.users(id) on delete cascade,
  reason         text not null check (char_length(reason) between 1 and 60),
  details        text check (char_length(details) <= 1000),
  status         text not null default 'open' check (status in ('open', 'approved', 'removed', 'dismissed')),
  resolved_by    uuid references auth.users(id) on delete set null,
  created_at     timestamptz not null default now()
);
alter table public.reports enable row level security;
create policy reports_insert on public.reports for insert with check (reporter_id = auth.uid() and status = 'open' and resolved_by is null);
create policy reports_read on public.reports for select using (reporter_id = auth.uid() or public.is_admin());
create policy reports_admin on public.reports for update using (public.is_admin()) with check (public.is_admin());

create table public.banned_words (
  word text primary key check (word = lower(word))
);
alter table public.banned_words enable row level security;
create policy banned_words_admin on public.banned_words for all using (public.is_admin()) with check (public.is_admin());

-- ------------------------------------------------------------------ notifications
create table public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  kind       text not null,
  title      text not null,
  body       text,
  href       text,
  read       boolean not null default false,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
alter table public.notifications enable row level security;
create policy notifications_read_own on public.notifications for select using (user_id = auth.uid());
create policy notifications_mark_own on public.notifications for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy notifications_delete_own on public.notifications for delete using (user_id = auth.uid());
revoke insert, update on public.notifications from anon, authenticated;
grant update (read) on public.notifications to authenticated;

-- ------------------------------------------------------------------ API keys (hash only — secret shown once)
create table public.api_keys (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users(id) on delete cascade,
  name         text not null check (char_length(name) between 1 and 60),
  prefix       text not null,                 -- e.g. 'vn_live_ab12'
  secret_hash  text not null unique,          -- sha256 of the secret; the secret itself is never stored
  last_used_at timestamptz,
  revoked_at   timestamptz,
  created_at   timestamptz not null default now()
);
alter table public.api_keys enable row level security;
create policy api_keys_read_own on public.api_keys for select using (user_id = auth.uid());
create policy api_keys_revoke_own on public.api_keys for update using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke select, insert, update, delete on public.api_keys from anon, authenticated;
grant select (id, user_id, name, prefix, last_used_at, revoked_at, created_at) on public.api_keys to authenticated; -- never expose secret_hash
grant update (revoked_at) on public.api_keys to authenticated;

-- ------------------------------------------------------------------ referrals, coupons, invoices
create table public.referrals (
  id              uuid primary key default gen_random_uuid(),
  referrer_id     uuid not null references auth.users(id) on delete cascade,
  referred_id     uuid unique references auth.users(id) on delete set null,
  code            text not null,
  status          text not null default 'signed_up' check (status in ('signed_up', 'converted')),
  credits_awarded int not null default 0,
  created_at      timestamptz not null default now()
);
alter table public.referrals enable row level security;
create policy referrals_read_own on public.referrals for select using (referrer_id = auth.uid() or public.is_admin());

create table public.coupons (
  code             text primary key check (code = upper(code)),
  percent_off      int not null check (percent_off between 1 and 100),
  applies_to       text not null default 'any' check (applies_to in ('any', 'monthly', 'yearly', 'topup')),
  expires_at       timestamptz,
  max_uses         int,
  uses             int not null default 0,
  show_banner      boolean not null default false,
  active           boolean not null default true,
  stripe_coupon_id text,
  created_at       timestamptz not null default now()
);
alter table public.coupons enable row level security;
create policy coupons_read_banner on public.coupons for select using ((active and show_banner) or public.is_admin());
create policy coupons_admin on public.coupons for all using (public.is_admin()) with check (public.is_admin());

create table public.invoices (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references auth.users(id) on delete cascade,
  number            text unique not null,
  amount_usd        numeric(10,2) not null,
  tax_usd           numeric(10,2) not null default 0,
  status            text not null check (status in ('paid', 'open', 'refunded', 'disputed', 'void')),
  description       text not null,
  pdf_url           text,                      -- Stripe-hosted invoice PDF
  stripe_invoice_id text unique,
  created_at        timestamptz not null default now()
);
create index invoices_user_idx on public.invoices (user_id, created_at desc);
alter table public.invoices enable row level security;
create policy invoices_read_own on public.invoices for select using (user_id = auth.uid() or public.is_admin());

-- ------------------------------------------------------------------ support, flags, audit
create table public.support_tickets (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid references auth.users(id) on delete set null,
  email       text not null check (email = lower(email)),
  category    text not null,
  subject     text not null check (char_length(subject) between 1 and 160),
  body        text not null check (char_length(body) between 1 and 5000),
  status      text not null default 'open' check (status in ('open', 'pending', 'closed')),
  priority    text not null default 'normal' check (priority in ('low', 'normal', 'high', 'urgent')),
  assignee_id uuid references auth.users(id) on delete set null,
  messages    jsonb not null default '[]',
  created_at  timestamptz not null default now()
);
alter table public.support_tickets enable row level security;
-- tickets (including anonymous contact-form tickets) are created by the server after rate limiting
create policy tickets_read_own on public.support_tickets for select using (user_id = auth.uid() or public.is_admin());
create policy tickets_admin on public.support_tickets for update using (public.is_admin()) with check (public.is_admin());

create table public.feature_flags (
  key         text primary key,
  description text,
  enabled     boolean not null default false,
  rollout_pct int not null default 0 check (rollout_pct between 0 and 100),
  updated_at  timestamptz not null default now()
);
create trigger feature_flags_touch before update on public.feature_flags for each row execute function public.touch_updated_at();
alter table public.feature_flags enable row level security;
create policy flags_read on public.feature_flags for select using (true);
create policy flags_admin on public.feature_flags for all using (public.is_admin()) with check (public.is_admin());

create table public.admin_audit_log (
  id          uuid primary key default gen_random_uuid(),
  actor_id    uuid references auth.users(id) on delete set null,
  action      text not null,                  -- 'credits.adjust', 'user.ban', 'settings.update', ...
  target_type text,
  target_id   text,
  reason      text,
  details     jsonb not null default '{}',
  ip          inet,
  created_at  timestamptz not null default now()
);
create index admin_audit_log_created_idx on public.admin_audit_log (created_at desc);
alter table public.admin_audit_log enable row level security;
create policy audit_admin_read on public.admin_audit_log for select using (public.is_admin());
-- append-only: no update/delete policies; inserts via service role / SECURITY DEFINER functions

-- =====================================================================================
-- Credit functions (SECURITY DEFINER, executed by the server only).
-- The amount passed in is the cost the SERVER computed from pricing_rules; the API never forwards a client value.
-- =====================================================================================

-- Reserve: atomic conditional decrement. Returns the hold id, or raises 'insufficient_credits'.
create or replace function public.reserve_credits(p_user uuid, p_generation uuid, p_amount int, p_description text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_balance int; v_hold uuid;
begin
  if p_amount is null or p_amount <= 0 then raise exception 'invalid_amount'; end if;
  update public.wallets set balance = balance - p_amount, held = held + p_amount, updated_at = now()
   where user_id = p_user and balance >= p_amount
   returning balance into v_balance;                    -- row lock + check in ONE statement
  if not found then raise exception 'insufficient_credits' using errcode = 'P0001'; end if;
  insert into public.credit_holds (user_id, generation_id, amount) values (p_user, p_generation, p_amount) returning id into v_hold;
  insert into public.credit_ledger (user_id, kind, amount, balance_after, status, description, ref)
       values (p_user, 'spend', -p_amount, v_balance, 'pending', p_description, p_generation::text);
  return v_hold;
end $$;

-- Capture: job succeeded. Idempotent (only acts on a 'held' hold).
create or replace function public.capture_credits(p_generation uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare h public.credit_holds;
begin
  update public.credit_holds set status = 'captured', settled_at = now()
   where generation_id = p_generation and status = 'held' returning * into h;
  if not found then return; end if;
  update public.wallets set held = held - h.amount, lifetime_spent = lifetime_spent + h.amount, updated_at = now() where user_id = h.user_id;
  update public.credit_ledger set status = 'settled' where ref = p_generation::text and kind = 'spend' and status = 'pending';
end $$;

-- Release: job failed/canceled → automatic refund. Idempotent.
create or replace function public.release_credits(p_generation uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare h public.credit_holds; v_balance int;
begin
  update public.credit_holds set status = 'released', settled_at = now()
   where generation_id = p_generation and status = 'held' returning * into h;
  if not found then return; end if;
  update public.wallets set balance = balance + h.amount, held = held - h.amount, updated_at = now()
   where user_id = h.user_id returning balance into v_balance;
  update public.credit_ledger set status = 'reversed' where ref = p_generation::text and kind = 'spend' and status = 'pending';
  insert into public.credit_ledger (user_id, kind, amount, balance_after, status, description, ref)
       values (h.user_id, 'refund', h.amount, v_balance, 'settled', 'Refunded · ' || p_reason, p_generation::text);
  update public.generations set refunded = true where id = p_generation;
end $$;

-- Grant: purchases, subscription renewals, referral/bonus/daily credits, admin adjustments (may be negative, needs actor + reason).
create or replace function public.grant_credits(p_user uuid, p_amount int, p_kind public.ledger_kind, p_description text, p_ref text default null, p_actor uuid default null)
returns int language plpgsql security definer set search_path = '' as $$
declare v_balance int;
begin
  if p_amount = 0 or p_kind in ('spend', 'refund') then raise exception 'invalid_amount'; end if;
  if p_amount < 0 and (p_kind <> 'admin_adjust' or p_actor is null) then raise exception 'only admins can deduct'; end if;
  update public.wallets set balance = greatest(0, balance + p_amount), updated_at = now()
   where user_id = p_user returning balance into v_balance;
  if not found then raise exception 'wallet_not_found'; end if;
  insert into public.credit_ledger (user_id, kind, amount, balance_after, status, description, ref, actor_id)
       values (p_user, p_kind, p_amount, v_balance, 'settled', p_description, p_ref, p_actor);
  if p_kind = 'admin_adjust' then
    insert into public.admin_audit_log (actor_id, action, target_type, target_id, reason, details)
         values (p_actor, 'credits.adjust', 'user', p_user::text, p_description, jsonb_build_object('amount', p_amount));
  end if;
  return v_balance;
end $$;

-- Daily free credits: at most once per UTC day, only for plans that have them. Returns credits granted (0 if none).
create or replace function public.grant_daily_credits(p_user uuid)
returns int language plpgsql security definer set search_path = '' as $$
declare v_amount int; v_balance int;
begin
  select p.daily_free_credits into v_amount
    from public.subscriptions s join public.plans p on p.id = s.plan_id
   where s.user_id = p_user;
  if coalesce(v_amount, 0) <= 0 then return 0; end if;
  update public.wallets set balance = balance + v_amount, last_daily_grant = (now() at time zone 'utc')::date, updated_at = now()
   where user_id = p_user and (last_daily_grant is null or last_daily_grant < (now() at time zone 'utc')::date)
   returning balance into v_balance;
  if not found then return 0; end if;
  insert into public.credit_ledger (user_id, kind, amount, balance_after, status, description)
       values (p_user, 'daily_grant', v_amount, v_balance, 'settled', 'Daily free credits');
  return v_amount;
end $$;

-- Only the service role may execute credit functions.
revoke all on function public.reserve_credits(uuid, uuid, int, text) from public, anon, authenticated;
revoke all on function public.capture_credits(uuid) from public, anon, authenticated;
revoke all on function public.release_credits(uuid, text) from public, anon, authenticated;
revoke all on function public.grant_credits(uuid, int, public.ledger_kind, text, text, uuid) from public, anon, authenticated;
revoke all on function public.grant_daily_credits(uuid) from public, anon, authenticated;
revoke all on function public.sync_likes_count() from public, anon, authenticated;
grant execute on function public.reserve_credits(uuid, uuid, int, text) to service_role;
grant execute on function public.capture_credits(uuid) to service_role;
grant execute on function public.release_credits(uuid, text) to service_role;
grant execute on function public.grant_credits(uuid, int, public.ledger_kind, text, text, uuid) to service_role;
grant execute on function public.grant_daily_credits(uuid) to service_role;

-- New user bootstrap: profile + wallet + free subscription. No credits here: the daily grant runs on first use.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_username text := 'user_' || substr(md5(new.id::text), 1, 12);
begin
  loop
    begin
      insert into public.profiles (user_id, username, display_name, locale)
           values (new.id, v_username,
                   left(coalesce(new.raw_user_meta_data->>'name', new.raw_user_meta_data->>'full_name', ''), 60),
                   case when new.raw_user_meta_data->>'locale' = 'ar' then 'ar' else 'en' end);
      exit;
    exception when unique_violation then
      v_username := 'user_' || substr(md5(random()::text || clock_timestamp()::text), 1, 12);
    end;
  end loop;
  insert into public.wallets (user_id, balance) values (new.id, 0);
  insert into public.subscriptions (user_id, plan_id, current_period_end) values (new.id, 'free', now() + interval '100 years');
  return new;
end $$;
revoke all on function public.handle_new_user() from public, anon, authenticated;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();
