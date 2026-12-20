-- Edit → Relight: fal IC-Light v2, $0.10 per output megapixel; the server caps the output at 1 MP → 16 ✦ (2.65×).
-- Off until a real run passes on staging.
insert into public.models (slug, kind, name, provider_id, provider_model, enabled, coming_soon, tags, sort, meta) values
  ('iclight-v2', 'image', 'IC-Light v2', 'fal', 'fal-ai/iclight-v2', false, false, array[]::text[], 95, '{"maker":"lllyasviel","description":{"en":"Relight a photo from any direction.","ar":"أعد إضاءة الصورة من أي اتجاه."},"utility":true}'::jsonb)
on conflict (slug) do nothing;
insert into public.model_routes (model_slug, provider_id, provider_model, provider_model_with_image, priority, versioned) values
  ('iclight-v2', 'fal', 'fal-ai/iclight-v2', null, 0, false)
on conflict do nothing;
insert into public.pricing_rules (tool, model_slug, unit, credits_per_unit, provider_usd_per_unit, multipliers) values
  ('model', 'iclight-v2', 'image', 16, 0.1, '{}'::jsonb)
on conflict (tool, model_slug) do nothing;
update public.pricing_rules set credits_per_unit = 16, provider_usd_per_unit = 0.1, updated_at = now() where tool = 'edit.relight' and model_slug is null;
