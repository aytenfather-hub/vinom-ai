-- Newest-generation models on Replicate (official models; schema + list price probed 2026-12-19 by /api/cron/model-probe).
-- All start OFF: each one is switched on only after a real staging test succeeds (docs/NIGHT_REPORT.md).
insert into public.models (slug, kind, name, provider_id, provider_model, enabled, coming_soon, tags, sort, meta) values
  ('nano-banana-3', 'image', 'Nano Banana 3', 'replicate', 'google/nano-banana-3', false, false, array['new', '4k']::text[], 7, '{"maker":"Google","description":{"en":"Google’s newest image model: edits, text and 4K.","ar":"أحدث موديل صور من Google: تعديل ونصوص و4K."},"utility":false}'::jsonb),
  ('flux-3-1', 'image', 'FLUX 3.1', 'replicate', 'black-forest-labs/flux-3.1-image', false, false, array['new', 'pro', '4k']::text[], 8, '{"maker":"Black Forest Labs","description":{"en":"Sharp detail, clean typography, up to 10 references.","ar":"تفاصيل حادة وخطوط نظيفة وحتى 10 صور مرجعية."},"utility":false}'::jsonb),
  ('kling-image-4', 'image', 'Kling Image 4.0', 'replicate', 'kwaivgi/kling-v4-image', false, false, array['new', '4k']::text[], 9, '{"maker":"Kuaishou","description":{"en":"2K or 4K images, consistent characters from references.","ar":"صور 2K أو 4K وشخصيات ثابتة من المراجع."},"utility":false}'::jsonb),
  ('ideogram-4-6', 'image', 'Ideogram 4.6', 'replicate', 'ideogram-ai/ideogram-4-6', false, false, array['new']::text[], 10, '{"maker":"Ideogram","description":{"en":"The best text inside images: posters, logos, ads.","ar":"أفضل نصوص داخل الصور: بوسترات وشعارات وإعلانات."},"utility":false}'::jsonb),
  ('gpt-image-2-6', 'image', 'GPT Image 2.6', 'replicate', 'openai/gpt-image-2.6-flare', false, false, array['new', 'pro']::text[], 11, '{"maker":"OpenAI","description":{"en":"OpenAI’s image model: dense text and layouts.","ar":"موديل الصور من OpenAI: نصوص كثيفة وتصاميم."},"utility":false}'::jsonb),
  ('veo-3-1', 'video', 'Veo 3.1', 'replicate', 'google/veo-3.1', false, false, array['new', 'sound', 'pro']::text[], 16, '{"maker":"Google","description":{"en":"Google’s best video, with native sound and speech.","ar":"أفضل فيديو من Google، بصوت وكلام مدمج."},"utility":false}'::jsonb),
  ('veo-3-1-fast', 'video', 'Veo 3.1 Fast', 'replicate', 'google/veo-3.1-fast', false, false, array['new', 'sound', 'fast']::text[], 17, '{"maker":"Google","description":{"en":"Veo 3.1 quality, faster and cheaper, with sound.","ar":"جودة Veo 3.1 أسرع وأرخص، مع الصوت."},"utility":false}'::jsonb),
  ('veo-3-1-lite', 'video', 'Veo 3.1 Lite', 'replicate', 'google/veo-3.1-lite', false, false, array['new', 'fast']::text[], 18, '{"maker":"Google","description":{"en":"The lowest-cost Veo, silent.","ar":"أرخص نسخة من Veo، بدون صوت."},"utility":false}'::jsonb),
  ('kling-4-5', 'video', 'Kling 4.5', 'replicate', 'kwaivgi/kling-v4.5-preview', false, false, array['new', 'pro']::text[], 19, '{"maker":"Kuaishou","description":{"en":"Kling’s newest: up to 15 s, start and end frames.","ar":"أحدث Kling: حتى 15 ثانية، إطار بداية ونهاية."},"utility":false}'::jsonb),
  ('omni-1-2', 'video', 'Gemini Omni 1.2 Flash', 'replicate', 'google/gemini-omni-1.2-flash', false, false, array['new', '4k']::text[], 20, '{"maker":"Google","description":{"en":"Up to 4K and 15 s, image or text to video.","ar":"حتى 4K و15 ثانية، من صورة أو نص."},"utility":false}'::jsonb),
  ('minimax-h3', 'video', 'MiniMax H3', 'replicate', 'minimax/h3', false, false, array['new']::text[], 21, '{"maker":"MiniMax","description":{"en":"Realistic motion and physics, 768p or 2K.","ar":"حركة وفيزياء واقعية، 768p أو 2K."},"utility":false}'::jsonb),
  ('minimax-h3-lite', 'video', 'MiniMax H3 Lite', 'replicate', 'minimax/h3-lite', false, false, array['new', 'fast']::text[], 22, '{"maker":"MiniMax","description":{"en":"Low-cost H3, 480p or 768p.","ar":"H3 بسعر منخفض، 480p أو 768p."},"utility":false}'::jsonb),
  ('happywan', 'video', 'HappyWan', 'replicate', 'alibaba/happywan', false, false, array['new', 'sound']::text[], 23, '{"maker":"Alibaba","description":{"en":"Video with sound, up to 15 s, 1080p.","ar":"فيديو بصوت، حتى 15 ثانية، 1080p."},"utility":false}'::jsonb),
  ('wan-3', 'video', 'Wan 3.0', 'replicate', 'alibaba/wan-3', false, false, array['new', 'fast']::text[], 24, '{"maker":"Alibaba","description":{"en":"Low-cost video up to 15 s, 1080p.","ar":"فيديو بسعر منخفض حتى 15 ثانية، 1080p."},"utility":false}'::jsonb)
on conflict (slug) do nothing;

insert into public.pricing_rules (tool, model_slug, unit, credits_per_unit, provider_usd_per_unit, multipliers) values
  ('model', 'nano-banana-3', 'image', 6, 0.0336, '{"res":{"1K":{"perUnit":6,"providerUsdPerUnit":0.0336},"2K":{"perUnit":8,"providerUsdPerUnit":0.0504},"4K":{"perUnit":18,"providerUsdPerUnit":0.1134}}}'::jsonb),
  ('model', 'flux-3-1', 'image', 5, 0.03, '{"res":{"1K":{"perUnit":5,"providerUsdPerUnit":0.03},"2K":{"perUnit":10,"providerUsdPerUnit":0.06},"4K":{"perUnit":43,"providerUsdPerUnit":0.28}}}'::jsonb),
  ('model', 'kling-image-4', 'image', 10, 0.063, '{"res":{"2K":{"perUnit":10,"providerUsdPerUnit":0.063},"4K":{"perUnit":15,"providerUsdPerUnit":0.094}}}'::jsonb),
  ('model', 'ideogram-4-6', 'image', 10, 0.06, '{"res":{"2K":{"perUnit":10,"providerUsdPerUnit":0.06},"4K":{"perUnit":31,"providerUsdPerUnit":0.2}}}'::jsonb),
  ('model', 'gpt-image-2-6', 'image', 14, 0.09, '{"res":{"1K":{"perUnit":14,"providerUsdPerUnit":0.09}}}'::jsonb),
  ('model', 'veo-3-1', 'second', 61, 0.4, '{"res":{"720p":{"perUnit":61,"providerUsdPerUnit":0.4},"1080p":{"perUnit":61,"providerUsdPerUnit":0.4},"720p:silent":{"perUnit":31,"providerUsdPerUnit":0.2},"1080p:silent":{"perUnit":31,"providerUsdPerUnit":0.2}}}'::jsonb),
  ('model', 'veo-3-1-fast', 'second', 23, 0.15, '{"res":{"720p":{"perUnit":23,"providerUsdPerUnit":0.15},"1080p":{"perUnit":23,"providerUsdPerUnit":0.15},"720p:silent":{"perUnit":16,"providerUsdPerUnit":0.1},"1080p:silent":{"perUnit":16,"providerUsdPerUnit":0.1}}}'::jsonb),
  ('model', 'veo-3-1-lite', 'second', 10, 0.06, '{"res":{"720p":{"perUnit":10,"providerUsdPerUnit":0.06},"1080p":{"perUnit":16,"providerUsdPerUnit":0.1}}}'::jsonb),
  ('model', 'kling-4-5', 'second', 10, 0.066, '{"res":{"480p":{"perUnit":10,"providerUsdPerUnit":0.066},"1080p":{"perUnit":38,"providerUsdPerUnit":0.246}}}'::jsonb),
  ('model', 'omni-1-2', 'second', 16, 0.105, '{"res":{"720p":{"perUnit":16,"providerUsdPerUnit":0.105},"1080p":{"perUnit":24,"providerUsdPerUnit":0.155},"4K":{"perUnit":47,"providerUsdPerUnit":0.31}}}'::jsonb),
  ('model', 'minimax-h3', 'second', 13, 0.08, '{"res":{"768p":{"perUnit":13,"providerUsdPerUnit":0.08},"2K":{"perUnit":20,"providerUsdPerUnit":0.13}}}'::jsonb),
  ('model', 'minimax-h3-lite', 'second', 4, 0.025, '{"res":{"480p":{"perUnit":4,"providerUsdPerUnit":0.025},"768p":{"perUnit":7,"providerUsdPerUnit":0.04}}}'::jsonb),
  ('model', 'happywan', 'second', 8, 0.05, '{"res":{"480p":{"perUnit":8,"providerUsdPerUnit":0.05},"720p":{"perUnit":16,"providerUsdPerUnit":0.1},"1080p":{"perUnit":31,"providerUsdPerUnit":0.2}}}'::jsonb),
  ('model', 'wan-3', 'second', 8, 0.05, '{"res":{"480p":{"perUnit":8,"providerUsdPerUnit":0.05},"720p":{"perUnit":16,"providerUsdPerUnit":0.1},"1080p":{"perUnit":31,"providerUsdPerUnit":0.2}}}'::jsonb)
on conflict (tool, model_slug) do update set unit = excluded.unit, credits_per_unit = excluded.credits_per_unit, provider_usd_per_unit = excluded.provider_usd_per_unit, multipliers = excluded.multipliers;

insert into public.model_routes (model_slug, provider_id, provider_model, provider_model_with_image, priority, versioned) values
  ('nano-banana-3', 'replicate', 'google/nano-banana-3', null, 0, false),
  ('flux-3-1', 'replicate', 'black-forest-labs/flux-3.1-image', null, 0, false),
  ('kling-image-4', 'replicate', 'kwaivgi/kling-v4-image', null, 0, false),
  ('ideogram-4-6', 'replicate', 'ideogram-ai/ideogram-4-6', null, 0, false),
  ('gpt-image-2-6', 'replicate', 'openai/gpt-image-2.6-flare', null, 0, false),
  ('veo-3-1', 'replicate', 'google/veo-3.1', null, 0, false),
  ('veo-3-1-fast', 'replicate', 'google/veo-3.1-fast', null, 0, false),
  ('veo-3-1-lite', 'replicate', 'google/veo-3.1-lite', null, 0, false),
  ('kling-4-5', 'replicate', 'kwaivgi/kling-v4.5-preview', null, 0, false),
  ('omni-1-2', 'replicate', 'google/gemini-omni-1.2-flash', null, 0, false),
  ('minimax-h3', 'replicate', 'minimax/h3', null, 0, false),
  ('minimax-h3-lite', 'replicate', 'minimax/h3-lite', null, 0, false),
  ('happywan', 'replicate', 'alibaba/happywan', null, 0, false),
  ('wan-3', 'replicate', 'alibaba/wan-3', null, 0, false)
on conflict (model_slug, provider_id) do nothing;
