-- Video editor: load clips and music through our own site (/api/editor/media), because our storage sends no
-- CORS header and the browser then refuses to record them ("Download video" failed with error code 4).
-- Additive. Off = the old behaviour (direct storage links).
insert into public.feature_flags (key, description, enabled, rollout_pct) values
  ('editor.media_proxy', 'Video editor: load clips and music through our own site so "Download video" can record them (our storage sends no CORS header)', true, 100)
on conflict (key) do nothing;
