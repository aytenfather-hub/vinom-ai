-- =====================================================================================
-- VINOM AI — public `site-media` bucket for the marketing pages' real media (flag ui.real_media).
-- Holds ONLY curated results of our own models, copied by the server (service role) from an admin's
-- generations. Public read (cacheable URLs, no signing); no insert/update/delete policy, so nobody but the
-- service role can write. Small limits: images and short loops only.
-- =====================================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('site-media', 'site-media', true, 10485760, array['image/webp', 'image/jpeg', 'image/png', 'video/mp4'])
on conflict (id) do update
  set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
