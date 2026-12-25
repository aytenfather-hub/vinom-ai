-- Provider pause switches + balance alerts. Additive: new flags and one setting only.
--  providers.replicate_paused: OFF. On = every model whose only routes are on Replicate shows "under maintenance",
--    is refused before any charge, and the router skips Replicate (models with a fal backup keep running there).
--    Off again = everything back as before.
--  providers.balance_guard: low / empty balance alerts (once per state), fal balance check, and the plain
--    "under maintenance, credits refunded" message when a provider is out of credit.
--  providers.suggest_alternatives: under a model that is under maintenance, offer working models.
insert into public.feature_flags (key, description, enabled, rollout_pct) values
  ('providers.replicate_paused', 'Pause Replicate: its models show "under maintenance · back soon", take no generations and charge nothing (turn off when Replicate is topped up)', false, 100),
  ('providers.balance_guard', 'Provider balance: alert once when Replicate / fal is low or empty, check fal''s balance every 30 min, and tell customers "under maintenance, refunded" when a provider is out of credit', true, 100),
  ('providers.suggest_alternatives', 'Under a model that is under maintenance, suggest up to 3 working models of the same kind', true, 100)
on conflict (key) do nothing;

insert into public.app_settings (key, value, description) values
  ('providers.fal_low_usd', '10', 'fal.ai: alert when its balance falls under this many US dollars (one alert; a second one when it runs out)')
on conflict (key) do nothing;
