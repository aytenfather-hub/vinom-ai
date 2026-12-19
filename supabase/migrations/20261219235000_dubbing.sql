-- Dubbing (ElevenLabs Dubbing API) for Audio → Dub & Translate (tool audio.dub, flag audio.dub).
-- The model is added switched off until one real test succeeds; the price is the existing audio.dub tool rule
-- (2 credits per second of video).
insert into public.models (slug, kind, name, provider_id, provider_model, enabled, coming_soon, tags, sort, meta) values
  ('eleven-dub', 'video', 'ElevenLabs Dubbing', 'elevenlabs', 'dubbing', false, false, array[]::text[], 94, '{"maker":"ElevenLabs","description":{"en":"Translate the speech in a video into another language, in the same voices.","ar":"ترجم الكلام في الفيديو للغة ثانية، بنفس الأصوات."},"utility":true}'::jsonb)
on conflict (slug) do nothing;

insert into public.model_routes (model_slug, provider_id, provider_model, provider_model_with_image, priority, versioned) values
  ('eleven-dub', 'elevenlabs', 'dubbing', null, 0, false)
on conflict do nothing;
