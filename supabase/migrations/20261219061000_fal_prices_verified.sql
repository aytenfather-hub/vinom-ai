-- fal model pages read 2026-12-19 (free probe): Seedream 5.5 2K = $0.0525/image, Muse Video 2 = $0.08/s. ✦ ≥ 2.5×.
update public.pricing_rules set multipliers = jsonb_set(coalesce(multipliers, '{}'::jsonb), '{res,2K}', '{"perUnit": 8, "providerUsdPerUnit": 0.0525}'::jsonb)
 where tool = 'model' and model_slug = 'seedream-5-5';
update public.pricing_rules set credits_per_unit = 13, provider_usd_per_unit = 0.08,
       multipliers = jsonb_set(coalesce(multipliers, '{}'::jsonb), '{res,720p}', '{"perUnit": 13, "providerUsdPerUnit": 0.08}'::jsonb)
 where tool = 'model' and model_slug = 'muse-video-2';
