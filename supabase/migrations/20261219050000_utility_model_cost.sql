-- Real cost per run of the utility models behind Edit → Upscale / Remove background (Replicate official page,
-- 2026-12-19: Real-ESRGAN ≈ $0.003, 851-labs background remover ≈ $0.00042), so admin margins are not 0.
-- What users pay is unchanged (edit.upscale-image / edit.remove-bg = 1 ✦, ≥ 2.5× the cost).
insert into public.pricing_rules (tool, model_slug, unit, credits_per_unit, provider_usd_per_unit, multipliers) values
  ('model', 'real-esrgan', 'image', 1, 0.003, '{}'::jsonb),
  ('model', 'bg-remover', 'image', 1, 0.00042, '{}'::jsonb)
on conflict (tool, model_slug) do nothing;
update public.pricing_rules set provider_usd_per_unit = 0.00042 where tool = 'edit.remove-bg' and model_slug is null and provider_usd_per_unit = 0.001;
