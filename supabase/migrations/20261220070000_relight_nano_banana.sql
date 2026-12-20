-- Edit → Relight runs as a Nano Banana edit ($0.039): fal IC-Light v2 failed on fal's side (410) in two real runs.
-- 6 ✦ → 2.55× at the lowest credit price. IC-Light stays disabled.
update public.pricing_rules set credits_per_unit = 6, provider_usd_per_unit = 0.039, updated_at = now() where tool = 'edit.relight' and model_slug is null;
update public.models set enabled = false where slug = 'iclight-v2';
