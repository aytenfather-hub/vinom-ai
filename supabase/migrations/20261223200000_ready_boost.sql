-- «Priority queue (Boost)»: real providers have no priority lane yet, so the plan line is hidden until one exists.
-- Additive only: one flag row, off.
insert into public.feature_flags (key, description, enabled, rollout_pct) values
  ('ready.boost', 'Show «Priority queue (Boost)» on plans (cards, comparison table, upgrade window, user menu). Off until paid jobs really skip a queue', false, 0)
on conflict (key) do nothing;
