-- The 20 VINOM voices (owner-approved 2026-12-23): real samples and portraits in the audio studio and on /tools/audio.
-- On: the picker shows the 20 VINOM voices. Off: the earlier voice list comes back (nothing was deleted).
insert into public.feature_flags (key, description, enabled, rollout_pct) values
  ('voices.vinom', 'The 20 VINOM voices (real samples + portraits) in the audio studio and on the audio tools page; off = earlier voice list', true, 100)
on conflict (key) do nothing;
