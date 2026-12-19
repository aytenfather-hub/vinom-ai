-- Hero video wall on the home page: off until a real check on staging passes.
insert into public.feature_flags (key, description, enabled, rollout_pct) values
  ('ui.hero_wall', 'Home hero: slow wall of real VINOM clips with a moving ember glow', false, 0)
on conflict (key) do nothing;
