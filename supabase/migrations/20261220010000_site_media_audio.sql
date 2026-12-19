-- site-media also holds the public demo voice sample (studio "Try a sample")
update storage.buckets
set allowed_mime_types = array['image/webp','image/jpeg','image/png','video/mp4','audio/mpeg']
where id = 'site-media';
