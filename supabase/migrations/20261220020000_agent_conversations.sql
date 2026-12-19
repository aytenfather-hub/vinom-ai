-- AI Director conversations (one row per conversation; the thread + shot plan live in `data`)
create table if not exists public.agent_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default '',
  stage text not null default 'format' check (stage in ('format','duration','style','plan')),
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists agent_conversations_user_idx on public.agent_conversations (user_id, updated_at desc);
alter table public.agent_conversations enable row level security;
create policy agent_conv_own_select on public.agent_conversations for select to authenticated using (user_id = (select auth.uid()));
create policy agent_conv_own_insert on public.agent_conversations for insert to authenticated with check (user_id = (select auth.uid()));
create policy agent_conv_own_update on public.agent_conversations for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy agent_conv_own_delete on public.agent_conversations for delete to authenticated using (user_id = (select auth.uid()));
create policy mfa_required on public.agent_conversations as restrictive for all to authenticated using ((select private.mfa_ok())) with check ((select private.mfa_ok()));
