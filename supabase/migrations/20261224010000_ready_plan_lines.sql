-- Plan lines for things not built yet show 🔒 «coming soon» on /pricing until their flag is on.
-- Additive only: two flag rows, off.
insert into public.feature_flags (key, description, enabled, rollout_pct) values
  ('ready.team_seats', 'Show Business team seats (and shared credits) as included on plans. Off: the line shows «coming soon». Turn on once inviting members and a shared balance really work', false, 0),
  ('ready.priority_support', 'Show priority support as included on plans. Off: the line shows «coming soon». Turn on once paid-plan messages are really answered first', false, 0)
on conflict (key) do nothing;
