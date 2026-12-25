-- Home gallery: each real example shows its exact prompt and model, with "Try the same idea" (opens the studio
-- with the same prompt and settings). Off → the earlier gallery. Additive only.
insert into public.feature_flags (key, description, enabled, rollout_pct)
values ('home.try_same_idea', 'Home gallery: real prompt per example + Try the same idea (opens the studio with the same prompt and settings)', true, 100)
on conflict (key) do nothing;
