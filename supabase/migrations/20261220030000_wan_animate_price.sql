-- Wan 2.2 Animate is billed by Replicate run time ($0.001525/s on H200, p50 ≈ $0.88 a run).
-- Price per second of output at a $0.20/s ceiling, ≥ 2.5× at the lowest credit price.
update public.pricing_rules set credits_per_unit = 32, provider_usd_per_unit = 0.2, updated_at = now()
where tool = 'model' and model_slug = 'wan-animate';
