-- Dubbing studio: a before/after example (an invented presenter talking about VINOM in Gulf Arabic, and VINOM's own
-- dub of it into English). Public samples are about VINOM only, never an account's brand. Additive: one switch.
insert into public.feature_flags (key, description, enabled, rollout_pct) values
  ('audio.dub_example', 'Dubbing studio: before/after example (VINOM sample, Gulf Arabic → English)', true, 100)
on conflict (key) do nothing;
