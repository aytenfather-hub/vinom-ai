-- Songs studio: MiniMax Music 2.6 on Replicate ($0.15 / song, flat). Closed until a real test passes.
insert into public.models (slug, kind, name, provider_id, provider_model, enabled, coming_soon, tags, sort, meta) values
  ('minimax-music-2-6', 'audio', 'MiniMax Music 2.6', 'replicate', 'minimax/music-2.6', false, false, array['new']::text[], 24, '{"maker":"MiniMax","description":{"en":"Full songs with vocals and lyrics, up to ~4 min.","ar":"أغاني كاملة بصوت وكلمات، حتى ٤ دقائق تقريباً."},"utility":false}'::jsonb)
on conflict (slug) do nothing;

insert into public.pricing_rules (tool, model_slug, unit, credits_per_unit, provider_usd_per_unit, multipliers) values
  ('model', 'minimax-music-2-6', 'clip', 23, 0.15, '{}'::jsonb)
on conflict (tool, model_slug) do nothing;

insert into public.model_routes (model_slug, provider_id, provider_model, provider_model_with_image, priority, versioned) values
  ('minimax-music-2-6', 'replicate', 'minimax/music-2.6', null, 0, false)
on conflict do nothing;

