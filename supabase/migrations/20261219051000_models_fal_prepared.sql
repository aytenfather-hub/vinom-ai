-- fal-only models, prepared and OFF (fal balance is $0): Seedream 5.5, Muse Image 2, Seedance 2.6, Grok Imagine 1.5 (+Lite),
-- Muse Video 2, MAGI-2. Research prices at fal's rate; checked on fal's page and by one real test before anything is switched on.
insert into public.models (slug, kind, name, provider_id, provider_model, enabled, coming_soon, tags, sort, meta) values
  ('seedream-5-5', 'image', 'Seedream 5.5', 'fal', 'bytedance/seedream/v5.5/text-to-image', false, false, array['new']::text[], 12, '{"maker":"ByteDance","description":{"en":"ByteDance’s newest images, up to 2K, 10 references.","ar":"أحدث صور ByteDance، حتى 2K و10 مراجع."},"utility":false}'::jsonb),
  ('muse-image-2', 'image', 'Muse Image 2', 'fal', 'meta/muse-image-2', false, false, array['new', 'fast']::text[], 13, '{"maker":"Meta","description":{"en":"Meta’s image model: clean text, 10 references.","ar":"موديل الصور من Meta: كتابة نظيفة و10 مراجع."},"utility":false}'::jsonb),
  ('seedance-2-6', 'video', 'Seedance 2.6', 'fal', 'bytedance/seedance-2.6/text-to-video', false, false, array['new', 'pro', 'sound', '4k']::text[], 25, '{"maker":"ByteDance","description":{"en":"ByteDance’s best video: sound, 4K, references.","ar":"أفضل فيديو من ByteDance: صوت و4K ومراجع."},"utility":false}'::jsonb),
  ('grok-imagine-1-5', 'video', 'Grok Imagine 1.5', 'fal', 'xai/grok-imagine-video/v1.5/text-to-video', false, false, array['new', 'sound']::text[], 26, '{"maker":"xAI","description":{"en":"xAI video with sound, up to 15 s.","ar":"فيديو xAI بالصوت، حتى 15 ثانية."},"utility":false}'::jsonb),
  ('grok-imagine-1-5-lite', 'video', 'Grok Imagine 1.5 Lite', 'fal', 'xai/grok-imagine-video/v1.5/lite/text-to-video', false, false, array['new', 'fast', 'sound']::text[], 27, '{"maker":"xAI","description":{"en":"Low-cost Grok video with sound.","ar":"فيديو Grok بالصوت بسعر منخفض."},"utility":false}'::jsonb),
  ('muse-video-2', 'video', 'Muse Video 2', 'fal', 'meta/muse-video-2/text-to-video', false, false, array['new', 'sound']::text[], 28, '{"maker":"Meta","description":{"en":"Meta video with sound, 720p.","ar":"فيديو Meta بالصوت، 720p."},"utility":false}'::jsonb),
  ('magi-2', 'video', 'MAGI-2', 'fal', 'sand-ai/magi-2/text-to-video', false, false, array['new', 'sound']::text[], 29, '{"maker":"Sand AI","description":{"en":"1080p video with sound and frames.","ar":"فيديو 1080p بالصوت والإطارات."},"utility":false}'::jsonb)
on conflict (slug) do nothing;

insert into public.pricing_rules (tool, model_slug, unit, credits_per_unit, provider_usd_per_unit, multipliers) values
  ('model', 'seedream-5-5', 'image', 5, 0.03, '{"res":{"1K":{"perUnit":5,"providerUsdPerUnit":0.03},"2K":{"perUnit":7,"providerUsdPerUnit":0.0405}}}'::jsonb),
  ('model', 'muse-image-2', 'image', 2, 0.01, '{"res":{"1K":{"perUnit":2,"providerUsdPerUnit":0.01}}}'::jsonb),
  ('model', 'seedance-2-6', 'second', 74, 0.488, '{"res":{"720p":{"perUnit":74,"providerUsdPerUnit":0.488},"1080p":{"perUnit":182,"providerUsdPerUnit":1.206},"4K":{"perUnit":294,"providerUsdPerUnit":1.944}}}'::jsonb),
  ('model', 'grok-imagine-1-5', 'second', 13, 0.08, '{"res":{"480p":{"perUnit":13,"providerUsdPerUnit":0.08},"720p":{"perUnit":22,"providerUsdPerUnit":0.14},"1080p":{"perUnit":38,"providerUsdPerUnit":0.25}}}'::jsonb),
  ('model', 'grok-imagine-1-5-lite', 'second', 4, 0.02, '{"res":{"480p":{"perUnit":4,"providerUsdPerUnit":0.02},"720p":{"perUnit":5,"providerUsdPerUnit":0.03}}}'::jsonb),
  ('model', 'muse-video-2', 'second', 25, 0.16, '{"res":{"720p":{"perUnit":25,"providerUsdPerUnit":0.16}}}'::jsonb),
  ('model', 'magi-2', 'second', 16, 0.1, '{"res":{"1080p":{"perUnit":16,"providerUsdPerUnit":0.1}}}'::jsonb)
on conflict (tool, model_slug) do update set unit = excluded.unit, credits_per_unit = excluded.credits_per_unit, provider_usd_per_unit = excluded.provider_usd_per_unit, multipliers = excluded.multipliers;

insert into public.model_routes (model_slug, provider_id, provider_model, provider_model_with_image, priority, versioned) values
  ('seedream-5-5', 'fal', 'bytedance/seedream/v5.5/text-to-image', 'bytedance/seedream/v5.5/edit', 0, false),
  ('muse-image-2', 'fal', 'meta/muse-image-2', 'meta/muse-image-2/edit', 0, false),
  ('seedance-2-6', 'fal', 'bytedance/seedance-2.6/text-to-video', 'bytedance/seedance-2.6/image-to-video', 0, false),
  ('grok-imagine-1-5', 'fal', 'xai/grok-imagine-video/v1.5/text-to-video', 'xai/grok-imagine-video/v1.5/image-to-video', 0, false),
  ('grok-imagine-1-5-lite', 'fal', 'xai/grok-imagine-video/v1.5/lite/text-to-video', 'xai/grok-imagine-video/v1.5/lite/image-to-video', 0, false),
  ('muse-video-2', 'fal', 'meta/muse-video-2/text-to-video', 'meta/muse-video-2/image-to-video', 0, false),
  ('magi-2', 'fal', 'sand-ai/magi-2/text-to-video', 'sand-ai/magi-2/image-to-video', 0, false)
on conflict (model_slug, provider_id) do nothing;
