-- Edit → Upscale video: fal Topaz (Proteus), per second of video by output resolution.
-- fal list price: $0.02/s up to 1080p, $0.08/s above 1080p. 1080p 4 ✦/s (3.3×), 4K 13 ✦/s (2.7×) at the lowest credit price.
-- Off until a real run passes on staging.
insert into public.models (slug, kind, name, provider_id, provider_model, enabled, coming_soon, tags, sort, meta) values
  ('topaz-video-upscale', 'video', 'Topaz Video Upscale', 'fal', 'fal-ai/topaz/upscale/video', false, false, array[]::text[], 94, '{"maker":"Topaz Labs","description":{"en":"Sharpen a video to 1080p or 4K.","ar":"ارفع دقة الفيديو إلى 1080p أو 4K."},"utility":true}'::jsonb)
on conflict (slug) do nothing;
insert into public.model_routes (model_slug, provider_id, provider_model, provider_model_with_image, priority, versioned) values
  ('topaz-video-upscale', 'fal', 'fal-ai/topaz/upscale/video', null, 0, false)
on conflict do nothing;
insert into public.pricing_rules (tool, model_slug, unit, credits_per_unit, provider_usd_per_unit, multipliers) values
  ('model', 'topaz-video-upscale', 'second', 4, 0.02, '{"res":{"1080p":{"perUnit":4,"providerUsdPerUnit":0.02},"4K":{"perUnit":13,"providerUsdPerUnit":0.08}}}'::jsonb)
on conflict (tool, model_slug) do nothing;
update public.pricing_rules set credits_per_unit = 4, provider_usd_per_unit = 0.02, updated_at = now() where tool = 'edit.upscale-video' and model_slug is null;
