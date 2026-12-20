-- Showcase media at top quality (T5): responsive renditions need AV1/VP9 video (WebM) and AVIF posters
-- next to the existing MP4/WebP. Public read only, as before; uploads stay service-role / signed-URL only.
update storage.buckets
   set allowed_mime_types = array['image/webp','image/avif','image/jpeg','image/png','video/mp4','video/webm','audio/mpeg']
 where id = 'site-media';
