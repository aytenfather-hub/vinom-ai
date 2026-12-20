-- Showcase media at top quality (T5): responsive renditions need AV1 video (WebM) and AVIF posters next to the
-- existing MP4/WebP, and the 1080p/4K masters are larger than 10 MB. Public read only, as before; uploads stay
-- service-role / one-time signed URL only. application/x-tar: one admin batch upload lands in inbox/, the selftest unpacker
-- checks every file's name and magic bytes and moves it to v2/, then removes the tar (inbox/ is never linked).
update storage.buckets
   set allowed_mime_types = array['image/webp','image/avif','image/jpeg','image/png','video/mp4','video/webm','audio/mpeg','application/x-tar'],
       file_size_limit = 52428800
 where id = 'site-media';
