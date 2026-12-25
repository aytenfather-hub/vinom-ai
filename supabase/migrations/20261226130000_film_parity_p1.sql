-- Film Studio, phase 1 (Higgsfield Cinema Studio parity). Additive: six new switches, all OFF for customers.
-- Admins always see these features (lib/server/gen/characters-gate.ts liveOrAdmin, and useFilmFeature in the browser).
insert into public.feature_flags (key, description, enabled, rollout_pct) values
  ('film.chain_frames',   'Film Studio: the last frame of a shot becomes the next shot''s start frame (per shot switch)', false, 0),
  ('film.director_panel', 'Film Studio: director panel (genre, era, camera, lens, focal length, aperture, light, mood) as fixed English words', false, 0),
  ('film.camera_combo',   'Film Studio: up to three camera moves per shot, each with a drawn animated preview', false, 0),
  ('film.script_v2',      'Film Studio: screenwriter v2 (15 s to 3 min, scenes of shots, shot types, rewrite one shot)', false, 0),
  ('film.cast',           'Film Studio: film characters: name and saved description go with every shot', false, 0),
  ('film.cost_plan',      'Film Studio: whole-film price per model before Generate all, cheap 480p draft first', false, 0)
on conflict (key) do nothing;
