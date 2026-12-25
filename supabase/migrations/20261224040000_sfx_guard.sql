-- Sound effects never speak: English sound description + Scribe check after generation (additive).
-- ON by default: it fixes a live bug (an Arabic description came back as a voice reading it). Turn it off to
-- send the user's words exactly as before.
insert into public.feature_flags (key, description, enabled, rollout_pct) values
  ('audio.sfx_guard', 'Sound effects: send an English sound description with «no speech», check the result with Scribe, remake once free, refund if it still speaks', true, 100)
on conflict (key) do nothing;
