-- Night 2026-12-25 task 5: beginner prompt builder under the image and video prompt boxes. Additive.
insert into public.feature_flags (key, description, enabled, rollout_pct)
values ('studio.prompt_builder', 'Prompt builder chips (who / motion / where / camera) under the studio prompt box', true, 100)
on conflict (key) do nothing;
