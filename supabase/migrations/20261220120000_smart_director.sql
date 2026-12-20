-- Smart director: a conversation can start as talk («مرحبا», «بكم؟») before there is an idea.
alter table public.agent_conversations drop constraint if exists agent_conversations_stage_check;
alter table public.agent_conversations add constraint agent_conversations_stage_check
  check (stage = any (array['chat'::text, 'format'::text, 'duration'::text, 'style'::text, 'plan'::text]));

insert into public.feature_flags (key, description, enabled, rollout_pct)
values ('agent.smart_director', 'AI Director reads each message (greeting, price, vague, clear, edit, off-topic) and answers in the creator''s dialect', false, 0)
on conflict (key) do nothing;
