-- Night 2026-12-25 task 7: global templates in Apps (trends, effects, world seasons). Additive.
insert into public.feature_flags (key, description, enabled, rollout_pct)
values ('apps.global_templates', 'Global templates in Apps: Earth Zoom, action figure, 360, Bullet Time, Crash Zoom, effects, world seasons', true, 100)
on conflict (key) do nothing;
