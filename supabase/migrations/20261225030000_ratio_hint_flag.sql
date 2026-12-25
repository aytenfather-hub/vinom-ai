-- Video studio: under "Aspect ratio", what the model makes and which models make 1:1 / 3:4 (nearest to 4:5). Additive.
insert into public.feature_flags (key, description, enabled, rollout_pct) values
  ('studio.ratio_hint', 'Video studio: show which sizes the model supports under Aspect ratio, and suggest models for 1:1 and 3:4 (4:5 is made by no video model)', true, 100)
on conflict (key) do nothing;
