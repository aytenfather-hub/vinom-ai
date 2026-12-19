-- Lip-sync v1: Kling Lip-Sync on Replicate (official page 2026-12-19: $0.014 per second of output video).
-- Added switched off (model disabled + flag studio.lipsync off) until one real test succeeds.
insert into public.models (slug, kind, name, provider_id, provider_model, enabled, coming_soon, tags, sort, meta) values
  ('kling-lip-sync', 'video', 'Kling Lip-Sync', 'replicate', 'kwaivgi/kling-lip-sync', false, false, array[]::text[], 93, '{"maker":"Kuaishou","description":{"en":"Make the person in a video say your voice file — any language.","ar":"خلّي الشخص في الفيديو ينطق ملف الصوت حقك — بأي لغة."},"utility":true}'::jsonb)
on conflict (slug) do nothing;

insert into public.pricing_rules (tool, model_slug, unit, credits_per_unit, provider_usd_per_unit, multipliers) values
  ('model', 'kling-lip-sync', 'second', 3, 0.014, '{}'::jsonb)
on conflict (tool, model_slug) do nothing;

insert into public.model_routes (model_slug, provider_id, provider_model, provider_model_with_image, priority, versioned) values
  ('kling-lip-sync', 'replicate', 'kwaivgi/kling-lip-sync', null, 0, false)
on conflict do nothing;

insert into public.feature_flags (key, description, enabled, rollout_pct) values
  ('studio.lipsync', 'Video → Edit → Lip sync with your own voice file (Kling Lip-Sync)', false, 0)
on conflict (key) do nothing;
