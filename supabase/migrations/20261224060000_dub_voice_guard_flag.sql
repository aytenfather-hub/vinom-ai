-- Dubbing keeps the speaker's gender (lib/server/gen/dub-guard.ts): pitch check of the speaker and of the dub; if the
-- dub came out in the other gender, or the provider refused to clone a short clip, the dub is re-voiced with our
-- library voice of the same gender, approximate age and target dialect, then checked again (still wrong → refund).
-- Also shows the short-clip note in the studio. OFF until the live dub lab has passed. Additive: one switch.
insert into public.feature_flags (key, description, enabled, rollout_pct) values
  ('audio.dub_voice_guard', 'Dubbing: check the dub keeps the speaker''s gender; same-gender library voice if not; short-clip note', false, 100)
on conflict (key) do nothing;
