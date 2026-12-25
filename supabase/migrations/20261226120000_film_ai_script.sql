-- Film Studio: the idea is split into shots by an AI screenwriter (cheapest Claude model), each shot a different
-- place, action and moment. Additive: one new switch. On, but the code is only on staging until the owner approves.
insert into public.feature_flags (key, description, enabled, rollout_pct)
values ('film.ai_script', 'Film Studio: AI screenwriter splits the idea into varied shots (Haiku; template if it fails)', true, 100)
on conflict (key) do nothing;
