-- =====================================================================================
-- VINOM AI — Phase 2 database schema (Supabase / Postgres 15+)
-- Mirrors the Phase-1 in-memory store (lib/server/db.ts) table-for-table.
--
-- Security model
--   * Every user-owned row has user_id → auth.users(id). RLS is ENABLED on every table.
--   * Users can read/write only their own rows; public rows (published generations, public profiles)
--     are readable by anyone. Admin access goes through the service role (server only) or is_admin().
--   * Credits are NEVER written by the client. wallets / credit_ledger / credit_holds have NO insert/update
--     policies for authenticated users: all mutations go through SECURITY DEFINER functions below,
--     called by the server with a cost it computed itself from pricing_rules (the browser never sends cost).
--   * Credit functions are atomic: one UPDATE ... WHERE balance >= amount (row lock) per call, no read-then-write.
-- =====================================================================================

create extension if not exists pgcrypto;
create extension if not exists citext;

-- ------------------------------------------------------------------ helpers
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles p where p.user_id = auth.uid() and p.role = 'admin' and p.status = 'active');
$$;

create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

-- ------------------------------------------------------------------ enums
create type user_role as enum ('user', 'admin');
create type user_status as enum ('active', 'suspended', 'banned', 'deleted');
create type plan_id as enum ('free', 'basic', 'pro', 'ultimate', 'business');
create type billing_interval as enum ('month', 'year');
create type sub_status as enum ('active', 'trialing', 'past_due', 'canceled');
create type ledger_kind as enum ('purchase', 'subscription', 'spend', 'refund', 'referral', 'admin_adjust', 'bonus', 'daily_grant');
create type ledger_status as enum ('pending', 'settled', 'reversed');
create type hold_status as enum ('held', 'captured', 'released');
create type media_kind as enum ('image', 'video', 'audio');
create type gen_status as enum ('queued', 'running', 'succeeded', 'failed', 'canceled');
create type project_kind as enum ('general', 'marketing', 'film');
create type member_role as enum ('owner', 'edit', 'view');
create type character_status as enum ('training', 'ready', 'failed');

-- ------------------------------------------------------------------ users & profiles
-- auth.users is managed by Supabase Auth. profiles holds public + app data.
create table public.profiles (
  user_id      uuid primary key references auth.users(id) on delete cascade,
  username     citext unique not null check (username ~ '^[a-z0-9._]{3,24}$'),
  display_name text not null default '',
  bio          text not null default '' check (char_length(bio) <= 280),
  avatar_url   text,
  links        jsonb not null default '[]',
  is_public    boolean not null default true,
  role         user_role not null default 'user',
  status       user_status not null default 'active',
  locale       text not null default 'en' check (locale in ('en', 'ar')),
  preferences  jsonb not null default '{}',     -- defaults, notifications, appearance, low_credit_threshold
  onboarded_at timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create trigger profiles_touch before update on public.profiles for each row execute function touch_updated_at();
alter table public.profiles enable row level security;
create policy profiles_read_public on public.profiles for select using (is_public or user_id = auth.uid() or is_admin());
create policy profiles_update_own on public.profiles for update using (user_id = auth.uid())
  with check (user_id = auth.uid() and role = (select role from public.profiles where user_id = auth.uid())
              and status = (select status from public.profiles where user_id = auth.uid())); -- users cannot promote/unban themselves

-- ------------------------------------------------------------------ plans & subscriptions
create table public.plans (
  id                 plan_id primary key,
  name               text not null,
  price_month_usd    numeric(10,2) not null,
  price_year_usd     numeric(10,2) not null,     -- per month, billed yearly
  monthly_credits    int not null,
  daily_free_credits int not null default 0,
  concurrency        int not null,
  max_resolution     text not null,
  boost_included     boolean not null default false,
  seats              int not null default 1,
  features           jsonb not null default '{}',
  sort               int not null default 0
);
alter table public.plans enable row level security;
create policy plans_read on public.plans for select using (true);

create table public.subscriptions (
  id                   uuid primary key default gen_random_uuid(),
  user_id              uuid not null unique references auth.users(id) on delete cascade,
  plan_id              plan_id not null references public.plans(id),
  interval             billing_interval not null default 'month',
  status               sub_status not null default 'active',
  current_period_end   timestamptz not null,
  cancel_at_period_end boolean not null default false,
  extra_concurrency    int not null default 0,
  stripe_subscription_id text unique,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
alter table public.subscriptions enable row level security;
create policy subs_read_own on public.subscriptions for select using (user_id = auth.uid() or is_admin());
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
create policy wallets_read_own on public.wallets for select using (user_id = auth.uid() or is_admin());

create table public.credit_holds (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  generation_id uuid not null unique,
  amount        int not null check (amount > 0),
  status        hold_status not null default 'held',
  created_at    timestamptz not null default now(),
  settled_at    timestamptz
);
alter table public.credit_holds enable row level security;
create policy holds_read_own on public.credit_holds for select using (user_id = auth.uid() or is_admin());

create table public.credit_ledger (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  kind          ledger_kind not null,
  amount        int not null,                  -- signed
  balance_after int not null,
  status        ledger_status not null default 'settled',
  description   text not null,
  ref           text,                          -- generation id / invoice id / referral id
  actor_id      uuid references auth.users(id), -- admin for admin_adjust
  created_at    timestamptz not null default now()
);
create index credit_ledger_user_idx on public.credit_ledger (user_id, created_at desc);
create unique index credit_ledger_refund_once on public.credit_ledger (ref) where kind = 'refund';
alter table public.credit_ledger enable row level security;
create policy ledger_read_own on public.credit_ledger for select using (user_id = auth.uid() or is_admin());

-- ------------------------------------------------------------------ providers, models, pricing
create table public.providers (
  id         text primary key,                 -- 'mock', 'fal', 'kling', 'veo' ...
  name       text not null,
  enabled    boolean not null default true,
  config     jsonb not null default '{}'       -- non-secret config only; secrets live in env / vault
);
alter table public.providers enable row level security;
create policy providers_admin on public.providers for all using (is_admin()) with check (is_admin());

create table public.models (
  slug        text primary key,
  kind        media_kind not null,
  name        text not null,
  provider_id text not null references public.providers(id),
  provider_model text,                          -- the provider's model identifier
  enabled     boolean not null default true,
  coming_soon boolean not null default false,
  tags        text[] not null default '{}',
  sort        int not null default 0,
  meta        jsonb not null default '{}'       -- bilingual name/description, capabilities
);
alter table public.models enable row level security;
create policy models_read on public.models for select using (true);
create policy models_admin on public.models for all using (is_admin()) with check (is_admin());

-- Central price table (= config/pricing.ts). The server computes cost from these rows only.
create table public.pricing_rules (
  id                     uuid primary key default gen_random_uuid(),
  tool                   text not null,          -- 'video.create', 'edit.image', ...
  model_slug             text references public.models(slug),
  unit                   text not null,          -- image | second | 100chars | 10seconds | clip
  credits_per_unit       numeric(10,3) not null check (credits_per_unit > 0),
  provider_usd_per_unit  numeric(10,5) not null default 0,
  multipliers            jsonb not null default '{}',  -- resolution, sound, multi_shot, bitrate, boost ...
  active                 boolean not null default true,
  updated_at             timestamptz not null default now(),
  unique (tool, model_slug)
);
alter table public.pricing_rules enable row level security;
create policy pricing_read on public.pricing_rules for select using (true);
create policy pricing_admin on public.pricing_rules for all using (is_admin()) with check (is_admin());

-- ------------------------------------------------------------------ presets
create table public.preset_categories (
  id    text primary key,
  name  jsonb not null,                         -- {en, ar}
  sort  int not null default 0
);
alter table public.preset_categories enable row level security;
create policy preset_cat_read on public.preset_categories for select using (true);
create policy preset_cat_admin on public.preset_categories for all using (is_admin()) with check (is_admin());

create table public.presets (
  slug          text primary key,
  category_id   text not null references public.preset_categories(id),
  kind          media_kind not null,
  name          jsonb not null,
  hidden_prompt text not null,
  models        text[] not null default '{}',
  preview_url   text,
  popularity    int not null default 0,
  is_new        boolean not null default false,
  enabled       boolean not null default true,
  featured      boolean not null default false
);
alter table public.presets enable row level security;
create policy presets_read on public.presets for select using (enabled or is_admin());
create policy presets_admin on public.presets for all using (is_admin()) with check (is_admin());

-- ------------------------------------------------------------------ projects
create table public.projects (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,  -- owner
  name        text not null check (char_length(name) between 1 and 120),
  kind        project_kind not null default 'general',
  description text,
  cover_url   text,
  data        jsonb not null default '{}',     -- studio state (scenes, shots, ad editor ...)
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create trigger projects_touch before update on public.projects for each row execute function touch_updated_at();

create table public.project_members (
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id    uuid references auth.users(id) on delete cascade,
  email      citext not null,
  role       member_role not null default 'view',
  accepted   boolean not null default false,
  invited_at timestamptz not null default now(),
  primary key (project_id, email)
);

create or replace function public.project_role(p uuid) returns member_role
language sql stable security definer set search_path = public as $$
  select case when exists (select 1 from projects where id = p and user_id = auth.uid()) then 'owner'::member_role
              else (select role from project_members where project_id = p and user_id = auth.uid() and accepted) end;
$$;

alter table public.projects enable row level security;
create policy projects_read on public.projects for select using (project_role(id) is not null or is_admin());
create policy projects_insert on public.projects for insert with check (user_id = auth.uid());
create policy projects_update on public.projects for update using (project_role(id) in ('owner', 'edit')) with check (true);
create policy projects_delete on public.projects for delete using (user_id = auth.uid());

alter table public.project_members enable row level security;
create policy members_read on public.project_members for select using (project_role(project_id) is not null or user_id = auth.uid());
create policy members_owner_write on public.project_members for all using (project_role(project_id) = 'owner') with check (project_role(project_id) = 'owner');

-- ------------------------------------------------------------------ generations, assets, folders
create table public.generations (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users(id) on delete cascade,
  project_id      uuid references public.projects(id) on delete set null,
  tool            text not null,
  model_slug      text references public.models(slug),
  prompt          text not null default '',
  negative_prompt text,
  params          jsonb not null default '{}',
  inputs          jsonb not null default '[]',
  cost            int not null check (cost >= 0),  -- written by the server from pricing_rules
  provider_usd    numeric(10,5) not null default 0,
  status          gen_status not null default 'queued',
  progress        int not null default 0 check (progress between 0 and 100),
  provider_id     text references public.providers(id),
  external_id     text,
  outputs         jsonb not null default '[]',
  error           text,
  refunded        boolean not null default false,
  favorite        boolean not null default false,
  published       boolean not null default false,
  likes_count     int not null default 0,
  created_at      timestamptz not null default now(),
  started_at      timestamptz,
  finished_at     timestamptz,
  deleted_at      timestamptz
);
create index generations_user_idx on public.generations (user_id, created_at desc);
create index generations_public_idx on public.generations (created_at desc) where published and deleted_at is null;
alter table public.generations enable row level security;
create policy gens_read on public.generations for select
  using (user_id = auth.uid() or (published and deleted_at is null) or is_admin()
         or (project_id is not null and project_role(project_id) is not null));
-- users may only toggle favorite / published / soft-delete their own rows; cost/status/outputs are server-written
create policy gens_update_own on public.generations for update using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke update on public.generations from authenticated;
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
  kind          media_kind not null,
  source        text not null check (source in ('generation', 'upload')),
  generation_id uuid references public.generations(id) on delete set null,
  folder_id     uuid references public.folders(id) on delete set null,
  name          text not null,
  storage_path  text not null,                 -- Supabase Storage path: {user_id}/...
  thumb_path    text,
  width int, height int, duration_sec numeric(8,2), size_bytes bigint,
  favorite      boolean not null default false,
  created_at    timestamptz not null default now(),
  trashed_at    timestamptz                    -- purged after 30 days by a scheduled job
);
create index assets_user_idx on public.assets (user_id, created_at desc);
alter table public.assets enable row level security;
create policy assets_own on public.assets for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy assets_admin_read on public.assets for select using (is_admin());
-- folder must belong to the same user
create or replace function public.check_asset_folder() returns trigger language plpgsql as $$
begin
  if new.folder_id is not null and not exists (select 1 from folders where id = new.folder_id and user_id = new.user_id) then
    raise exception 'folder does not belong to user';
  end if;
  return new;
end $$;
create trigger assets_folder_owner before insert or update on public.assets for each row execute function check_asset_folder();

-- Storage: bucket 'media' with paths '{user_id}/...'
-- create policy "own media" on storage.objects for all using (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text)
--   with check (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);

-- ------------------------------------------------------------------ characters
create table public.characters (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  name          text not null,
  handle        citext not null check (handle ~ '^[a-z0-9_]{2,24}$'),
  description   text,
  status        character_status not null default 'training',
  generation_id uuid references public.generations(id),  -- the training job (credits)
  consent_at    timestamptz not null,                     -- explicit likeness consent is mandatory
  cover_url     text,
  created_at    timestamptz not null default now(),
  unique (user_id, handle)
);
alter table public.characters enable row level security;
create policy characters_own on public.characters for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create table public.character_images (
  id           uuid primary key default gen_random_uuid(),
  character_id uuid not null references public.characters(id) on delete cascade,
  user_id      uuid not null references auth.users(id) on delete cascade,
  storage_path text not null,
  created_at   timestamptz not null default now()
);
alter table public.character_images enable row level security;
create policy character_images_own on public.character_images for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ------------------------------------------------------------------ community
create table public.likes (
  user_id       uuid not null references auth.users(id) on delete cascade,
  generation_id uuid not null references public.generations(id) on delete cascade,
  created_at    timestamptz not null default now(),
  primary key (user_id, generation_id)
);
alter table public.likes enable row level security;
create policy likes_read on public.likes for select using (true);
create policy likes_own on public.likes for insert with check (user_id = auth.uid()
  and exists (select 1 from generations g where g.id = generation_id and g.published and g.deleted_at is null));
create policy likes_delete_own on public.likes for delete using (user_id = auth.uid());

create table public.follows (
  follower_id uuid not null references auth.users(id) on delete cascade,
  followee_id uuid not null references auth.users(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);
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
alter table public.comments enable row level security;
create policy comments_read on public.comments for select using (not hidden or user_id = auth.uid() or is_admin());
create policy comments_insert on public.comments for insert with check (user_id = auth.uid());
create policy comments_delete on public.comments for delete using (user_id = auth.uid() or is_admin());

create table public.reports (
  id            uuid primary key default gen_random_uuid(),
  reporter_id   uuid not null references auth.users(id) on delete cascade,
  generation_id uuid references public.generations(id) on delete cascade,
  target_user_id uuid references auth.users(id) on delete cascade,
  reason        text not null,
  details       text,
  status        text not null default 'open' check (status in ('open', 'approved', 'removed', 'dismissed')),
  resolved_by   uuid references auth.users(id),
  created_at    timestamptz not null default now()
);
alter table public.reports enable row level security;
create policy reports_insert on public.reports for insert with check (reporter_id = auth.uid());
create policy reports_read on public.reports for select using (reporter_id = auth.uid() or is_admin());
create policy reports_admin on public.reports for update using (is_admin()) with check (is_admin());

create table public.banned_words (
  word text primary key
);
alter table public.banned_words enable row level security;
create policy banned_words_admin on public.banned_words for all using (is_admin()) with check (is_admin());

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
revoke update on public.notifications from authenticated;
grant update (read) on public.notifications to authenticated;

-- ------------------------------------------------------------------ API keys (hash only — secret shown once)
create table public.api_keys (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users(id) on delete cascade,
  name         text not null,
  prefix       text not null,                 -- e.g. 'vn_live_ab12'
  secret_hash  text not null,                 -- sha256 of the secret; the secret itself is never stored
  last_used_at timestamptz,
  revoked_at   timestamptz,
  created_at   timestamptz not null default now()
);
alter table public.api_keys enable row level security;
create policy api_keys_read_own on public.api_keys for select using (user_id = auth.uid());
create policy api_keys_revoke_own on public.api_keys for update using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke select on public.api_keys from authenticated;
grant select (id, user_id, name, prefix, last_used_at, revoked_at, created_at) on public.api_keys to authenticated; -- never expose secret_hash

-- ------------------------------------------------------------------ referrals, coupons, invoices
create table public.referrals (
  id           uuid primary key default gen_random_uuid(),
  referrer_id  uuid not null references auth.users(id) on delete cascade,
  referred_id  uuid unique references auth.users(id) on delete set null,
  code         text not null,
  status       text not null default 'signed_up' check (status in ('signed_up', 'converted')),
  credits_awarded int not null default 0,
  created_at   timestamptz not null default now()
);
alter table public.referrals enable row level security;
create policy referrals_read_own on public.referrals for select using (referrer_id = auth.uid() or is_admin());

create table public.coupons (
  code          citext primary key,
  percent_off   int not null check (percent_off between 1 and 100),
  applies_to    text not null default 'any',  -- 'yearly', 'monthly', 'topup', 'any'
  expires_at    timestamptz,
  max_uses      int,
  uses          int not null default 0,
  show_banner   boolean not null default false,
  active        boolean not null default true,
  created_at    timestamptz not null default now()
);
alter table public.coupons enable row level security;
create policy coupons_read_banner on public.coupons for select using ((active and show_banner) or is_admin());
create policy coupons_admin on public.coupons for all using (is_admin()) with check (is_admin());

create table public.invoices (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  number      text unique not null,
  amount_usd  numeric(10,2) not null,
  tax_usd     numeric(10,2) not null default 0,
  status      text not null check (status in ('paid', 'open', 'refunded', 'disputed', 'void')),
  description text not null,
  pdf_url     text,
  stripe_invoice_id text unique,
  created_at  timestamptz not null default now()
);
alter table public.invoices enable row level security;
create policy invoices_read_own on public.invoices for select using (user_id = auth.uid() or is_admin());

-- ------------------------------------------------------------------ support, flags, audit
create table public.support_tickets (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid references auth.users(id) on delete set null,
  email       citext not null,
  category    text not null,
  subject     text not null,
  body        text not null,
  status      text not null default 'open' check (status in ('open', 'pending', 'closed')),
  priority    text not null default 'normal' check (priority in ('low', 'normal', 'high', 'urgent')),
  assignee_id uuid references auth.users(id),
  messages    jsonb not null default '[]',
  created_at  timestamptz not null default now()
);
alter table public.support_tickets enable row level security;
create policy tickets_insert on public.support_tickets for insert with check (user_id is null or user_id = auth.uid());
create policy tickets_read_own on public.support_tickets for select using (user_id = auth.uid() or is_admin());
create policy tickets_admin on public.support_tickets for update using (is_admin()) with check (is_admin());

create table public.feature_flags (
  key         text primary key,
  description text,
  enabled     boolean not null default false,
  rollout_pct int not null default 0 check (rollout_pct between 0 and 100),
  updated_at  timestamptz not null default now()
);
alter table public.feature_flags enable row level security;
create policy flags_read on public.feature_flags for select using (true);
create policy flags_admin on public.feature_flags for all using (is_admin()) with check (is_admin());

create table public.admin_audit_log (
  id          uuid primary key default gen_random_uuid(),
  actor_id    uuid not null references auth.users(id),
  action      text not null,                  -- 'credits.adjust', 'user.ban', 'impersonate.start', ...
  target_type text,
  target_id   text,
  reason      text,
  details     jsonb not null default '{}',
  ip          inet,
  created_at  timestamptz not null default now()
);
alter table public.admin_audit_log enable row level security;
create policy audit_admin_read on public.admin_audit_log for select using (is_admin());
-- append-only: no update/delete policies; inserts via service role / SECURITY DEFINER functions

-- =====================================================================================
-- Credit functions (SECURITY DEFINER, executed by the server only).
-- The amount passed in is the cost the SERVER computed from pricing_rules; the API never forwards a client value.
-- =====================================================================================

-- Reserve: atomic conditional decrement. Returns the hold id, or raises 'insufficient_credits'.
create or replace function public.reserve_credits(p_user uuid, p_generation uuid, p_amount int, p_description text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_balance int; v_hold uuid;
begin
  if p_amount is null or p_amount <= 0 then raise exception 'invalid_amount'; end if;
  update wallets set balance = balance - p_amount, held = held + p_amount, updated_at = now()
   where user_id = p_user and balance >= p_amount
   returning balance into v_balance;                    -- row lock + check in ONE statement
  if not found then raise exception 'insufficient_credits' using errcode = 'P0001'; end if;
  insert into credit_holds (user_id, generation_id, amount) values (p_user, p_generation, p_amount) returning id into v_hold;
  insert into credit_ledger (user_id, kind, amount, balance_after, status, description, ref)
       values (p_user, 'spend', -p_amount, v_balance, 'pending', p_description, p_generation::text);
  return v_hold;
end $$;

-- Capture: job succeeded. Idempotent (only acts on a 'held' hold).
create or replace function public.capture_credits(p_generation uuid)
returns void language plpgsql security definer set search_path = public as $$
declare h credit_holds;
begin
  update credit_holds set status = 'captured', settled_at = now()
   where generation_id = p_generation and status = 'held' returning * into h;
  if not found then return; end if;
  update wallets set held = held - h.amount, lifetime_spent = lifetime_spent + h.amount, updated_at = now() where user_id = h.user_id;
  update credit_ledger set status = 'settled' where ref = p_generation::text and kind = 'spend' and status = 'pending';
end $$;

-- Release: job failed/canceled → automatic refund. Idempotent.
create or replace function public.release_credits(p_generation uuid, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare h credit_holds; v_balance int;
begin
  update credit_holds set status = 'released', settled_at = now()
   where generation_id = p_generation and status = 'held' returning * into h;
  if not found then return; end if;
  update wallets set balance = balance + h.amount, held = held - h.amount, updated_at = now()
   where user_id = h.user_id returning balance into v_balance;
  update credit_ledger set status = 'reversed' where ref = p_generation::text and kind = 'spend' and status = 'pending';
  insert into credit_ledger (user_id, kind, amount, balance_after, status, description, ref)
       values (h.user_id, 'refund', h.amount, v_balance, 'settled', 'Refunded · ' || p_reason, p_generation::text);
  update generations set refunded = true where id = p_generation;
end $$;

-- Grant: purchases, subscription renewals, referral/bonus/daily credits, admin adjustments (may be negative, needs actor + reason).
create or replace function public.grant_credits(p_user uuid, p_amount int, p_kind ledger_kind, p_description text, p_ref text default null, p_actor uuid default null)
returns int language plpgsql security definer set search_path = public as $$
declare v_balance int;
begin
  if p_amount = 0 or p_kind in ('spend', 'refund') then raise exception 'invalid_amount'; end if;
  if p_amount < 0 and (p_kind <> 'admin_adjust' or p_actor is null) then raise exception 'only admins can deduct'; end if;
  update wallets set balance = greatest(0, balance + p_amount), updated_at = now()
   where user_id = p_user returning balance into v_balance;
  if not found then raise exception 'wallet_not_found'; end if;
  insert into credit_ledger (user_id, kind, amount, balance_after, status, description, ref, actor_id)
       values (p_user, p_kind, p_amount, v_balance, 'settled', p_description, p_ref, p_actor);
  if p_kind = 'admin_adjust' then
    insert into admin_audit_log (actor_id, action, target_type, target_id, reason, details)
         values (p_actor, 'credits.adjust', 'user', p_user::text, p_description, jsonb_build_object('amount', p_amount));
  end if;
  return v_balance;
end $$;

-- Only the service role may execute credit functions.
revoke all on function public.reserve_credits(uuid, uuid, int, text) from public, anon, authenticated;
revoke all on function public.capture_credits(uuid) from public, anon, authenticated;
revoke all on function public.release_credits(uuid, text) from public, anon, authenticated;
revoke all on function public.grant_credits(uuid, int, ledger_kind, text, text, uuid) from public, anon, authenticated;

-- New user bootstrap: profile + wallet + free subscription.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (user_id, username, display_name)
       values (new.id, 'user_' || substr(replace(new.id::text, '-', ''), 1, 10), coalesce(new.raw_user_meta_data->>'name', ''));
  insert into wallets (user_id, balance) values (new.id, 0);
  insert into subscriptions (user_id, plan_id, current_period_end) values (new.id, 'free', now() + interval '100 years');
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- Seed plans (mirrors config/plans.ts)
insert into public.plans (id, name, price_month_usd, price_year_usd, monthly_credits, daily_free_credits, concurrency, max_resolution, boost_included, seats, sort) values
  ('free', 'Free', 0, 0, 0, 10, 1, '720p', false, 1, 0),
  ('basic', 'Basic', 9, 7, 300, 0, 2, '1080p', false, 1, 1),
  ('pro', 'Pro', 29, 23, 1200, 0, 4, '1080p', true, 1, 2),
  ('ultimate', 'Ultimate', 79, 63, 4000, 0, 8, '4K', true, 1, 3),
  ('business', 'Business', 199, 159, 12000, 0, 16, '4K', true, 10, 4);
