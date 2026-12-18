-- =====================================================================================
-- VINOM AI — 0002 private storage buckets + ownership policies.
--
-- Every object lives under '{user_id}/...'. All three buckets are PRIVATE: files are served with
-- short-lived signed URLs created by the server (after an ownership / published check).
--   uploads      user files (references, start/end frames, character photos). The browser may write
--                only inside its own folder; the server re-checks the file's magic bytes before use.
--   generations  provider results copied by the server (service role). Users can only read their own.
--   avatars      profile pictures. Owner read/write; other people see them through server-signed URLs.
-- Size / type limits are enforced by Storage itself (and again by the API).
-- =====================================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('uploads', 'uploads', false, 52428800,                       -- 50 MB (Supabase Free plan max per file)
     array['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'video/mp4', 'video/quicktime', 'video/webm',
           'audio/mpeg', 'audio/wav', 'audio/x-wav', 'audio/mp4', 'audio/ogg', 'audio/webm']),
  ('generations', 'generations', false, 52428800,
     array['image/png', 'image/jpeg', 'image/webp', 'video/mp4', 'video/webm', 'audio/mpeg', 'audio/wav', 'audio/mp4']),
  ('avatars', 'avatars', false, 2097152,                        -- 2 MB
     array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update
  set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- ------------------------------------------------------------------ uploads: owner full access to own folder
create policy "uploads: owner read" on storage.objects for select to authenticated
  using (bucket_id = 'uploads' and (storage.foldername(name))[1] = (select auth.uid()::text));
create policy "uploads: owner insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'uploads' and (storage.foldername(name))[1] = (select auth.uid()::text));
create policy "uploads: owner update" on storage.objects for update to authenticated
  using (bucket_id = 'uploads' and (storage.foldername(name))[1] = (select auth.uid()::text))
  with check (bucket_id = 'uploads' and (storage.foldername(name))[1] = (select auth.uid()::text));
create policy "uploads: owner delete" on storage.objects for delete to authenticated
  using (bucket_id = 'uploads' and (storage.foldername(name))[1] = (select auth.uid()::text));

-- ------------------------------------------------------------------ generations: owner read only (server writes)
create policy "generations: owner read" on storage.objects for select to authenticated
  using (bucket_id = 'generations' and (storage.foldername(name))[1] = (select auth.uid()::text));

-- ------------------------------------------------------------------ avatars: owner full access to own folder
create policy "avatars: owner read" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid()::text));
create policy "avatars: owner insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid()::text));
create policy "avatars: owner update" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid()::text))
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid()::text));
create policy "avatars: owner delete" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid()::text));
