-- A provider that answered "out of credit" stays "under maintenance · back soon" for up to 6 hours (not only the
-- 30-minute cooldown), so customers stop pressing Generate into a refund. Ends on a success, on the admin's
-- "Resume now" after a top-up, or after 6 hours (one try). Additive; off = the old 30-minute cooldown only.
insert into public.feature_flags (key, description, enabled, rollout_pct) values
  ('providers.auto_maintenance', 'Out of credit at a provider: its models show "under maintenance · back soon" until a top-up + "Resume now" in Admin → Models (or 6 h), instead of failing and refunding every 30 min', true, 100)
on conflict (key) do nothing;
