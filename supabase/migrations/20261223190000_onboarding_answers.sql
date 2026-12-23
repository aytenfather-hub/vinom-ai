-- Welcome questions (8 steps after sign-up). One row per person; every answer is optional (each step can be skipped).
-- Additive only. RLS: a person reads and writes only their own row; admins read every row (the admin stats page).
create table if not exists public.onboarding_answers (
  user_id uuid primary key references auth.users (id) on delete cascade,
  usage text check (usage in ('personal', 'work', 'business', 'school')),
  goal text check (goal in ('social', 'sell', 'clients', 'create', 'learn')),
  experience text check (experience in ('new', 'some', 'pro')),
  interests text[] not null default '{}',
  heard_from text check (heard_from in ('tiktok', 'instagram', 'x', 'youtube', 'snapchat', 'google', 'friend', 'ai', 'other')),
  heard_ai text check (heard_ai in ('chatgpt', 'claude', 'gemini', 'perplexity', 'copilot', 'other')),
  pain text check (pain in ('price', 'quality', 'time', 'arabic', 'tools', 'learning')),
  username_changed boolean not null default false,
  skipped_steps text[] not null default '{}',
  skipped_all boolean not null default false,
  locale text check (locale in ('ar', 'en')),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint onboarding_answers_ai_only_with_ai check (heard_ai is null or heard_from = 'ai'),
  constraint onboarding_answers_interests_max check (cardinality(interests) <= 12),
  constraint onboarding_answers_skipped_max check (cardinality(skipped_steps) <= 7)
);

create index if not exists onboarding_answers_completed_at_idx on public.onboarding_answers (completed_at desc);

alter table public.onboarding_answers enable row level security;

drop policy if exists onboarding_answers_read on public.onboarding_answers;
create policy onboarding_answers_read on public.onboarding_answers
  for select using (user_id = (select auth.uid()) or (select private.is_admin()));

drop policy if exists onboarding_answers_insert on public.onboarding_answers;
create policy onboarding_answers_insert on public.onboarding_answers
  for insert with check (user_id = (select auth.uid()));

drop policy if exists onboarding_answers_update on public.onboarding_answers;
create policy onboarding_answers_update on public.onboarding_answers
  for update using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- no delete policy: rows go with the account (on delete cascade)

insert into public.feature_flags (key, description, enabled, rollout_pct) values
  ('onboarding.welcome_v2', 'The 8 welcome questions after sign-up (usage, goal, experience, what to try, where you heard of us, biggest pain, @username, finish). Off: the old 3-step welcome', false, 0)
on conflict (key) do nothing;
