-- Home message: "a global platform for the newest AI, fully in Arabic" (hero + page description), with the real
-- number of models. Off → the earlier hero text. Additive only.
insert into public.feature_flags (key, description, enabled, rollout_pct)
values ('home.global_message', 'Home hero + description: global platform for the newest AI, fully in Arabic (real model count)', true, 100)
on conflict (key) do nothing;
