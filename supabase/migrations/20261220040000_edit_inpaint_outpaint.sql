-- Edit → Inpaint (FLUX.1 Fill Pro, $0.05/image) and Edit → Outpaint (Bria Expand, $0.04/image) on Replicate.
-- Off until a real run passes on staging; prices ≥ 2.5× at the lowest credit price (8 ✦ → 2.65×, 7 ✦ → 2.9×).
insert into public.models (slug, kind, name, provider_id, provider_model, enabled, coming_soon, tags, sort, meta) values
  ('flux-fill-pro', 'image', 'FLUX.1 Fill Pro', 'replicate', 'black-forest-labs/flux-fill-pro', false, false, array[]::text[], 92, '{"maker":"Black Forest Labs","description":{"en":"Repaint the part of an image you brush over.","ar":"أعد رسم الجزء الذي تلوّنه من الصورة."},"utility":true}'::jsonb),
  ('bria-expand', 'image', 'Bria Expand', 'replicate', 'bria/expand-image', false, false, array[]::text[], 93, '{"maker":"Bria","description":{"en":"Extend an image beyond its edges.","ar":"وسّع الصورة خارج حدودها."},"utility":true}'::jsonb)
on conflict (slug) do nothing;
insert into public.model_routes (model_slug, provider_id, provider_model, provider_model_with_image, priority, versioned) values
  ('flux-fill-pro', 'replicate', 'black-forest-labs/flux-fill-pro', null, 0, false),
  ('bria-expand', 'replicate', 'bria/expand-image', null, 0, false)
on conflict do nothing;
insert into public.pricing_rules (tool, model_slug, unit, credits_per_unit, provider_usd_per_unit, multipliers) values
  ('model', 'flux-fill-pro', 'image', 8, 0.05, '{}'::jsonb),
  ('model', 'bria-expand', 'image', 7, 0.04, '{}'::jsonb)
on conflict (tool, model_slug) do nothing;
update public.pricing_rules set credits_per_unit = 8, provider_usd_per_unit = 0.05, updated_at = now() where tool = 'edit.inpaint' and model_slug is null;
update public.pricing_rules set credits_per_unit = 7, provider_usd_per_unit = 0.04, updated_at = now() where tool = 'edit.outpaint' and model_slug is null;
