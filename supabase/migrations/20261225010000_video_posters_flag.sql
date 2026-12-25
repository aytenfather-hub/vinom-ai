-- Video cover images (posters) for History cards: made once when a video result is stored, and for older videos
-- a few at a time by the site's generations sweep. On by default (a fix for black cards); off = no new posters.
-- Additive only.
insert into public.feature_flags (key, description, enabled, rollout_pct) values
  ('media.video_posters', 'Video results: make and keep a cover image (poster) so History cards never show a black box', true, 100)
on conflict (key) do nothing;
