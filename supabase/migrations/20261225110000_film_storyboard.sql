-- Film Studio (night 2026-12-25, task 10). Additive: two switches, nothing else changes.
-- film.storyboard: idea → storyboard (free), same character in every shot, sound step, "Open in editor". On.
-- film.live: customers may open Film Studio and generate shots. Off: admins only (the page stays a 404 for others).
insert into public.feature_flags (key, description, enabled, rollout_pct) values
  ('film.storyboard', 'Film Studio: idea → storyboard (free), same character, sound step, open in video editor', true, 100),
  ('film.live', 'Film Studio for customers (paid shot generation). Off = admins only', false, 100)
on conflict (key) do nothing;
