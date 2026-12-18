-- =====================================================================================
-- Audio prices on the ElevenLabs Starter plan ($5 / 30,000 credits = $0.0001667 per credit),
-- every price ≥ 2.5× provider cost at the lowest price we sell a credit for ($199 / 12,000 = $0.01658 per ✦):
--   Flash v2.5  0.5 credit/char   → $0.00833 / 100 chars → 2 ✦ (4.0×)   was 1 ✦ (2.0×)
--   v3          1 credit/char     → $0.01667 / 100 chars → 3 ✦ (3.0×)   was 2 ✦ (2.0×)
--   SFX         40 credits/s      → $0.00667 / second    → 2 ✦/s (5.0×) was 3 ✦ per clip (1.5× for 5 s, 0.7× for 10 s)
--   Music       ≈ 900 credits/min → $0.025 / 10 s        → 4 ✦ (2.65×)  unchanged price, real cost corrected (model still off)
-- The real cost of each ElevenLabs job is booked from the credits it reports × elevenlabs.usd_per_credit.
-- =====================================================================================

insert into public.app_settings (key, value, description) values
  ('elevenlabs.usd_per_credit', '0.000166667', 'ElevenLabs plan price per credit (Starter: $5 / 30,000). Used to book the real cost of each audio job.')
on conflict (key) do nothing;

update public.pricing_rules set credits_per_unit = 2, provider_usd_per_unit = 0.00833, unit = '100chars', updated_at = now()
 where tool = 'model' and model_slug = 'eleven-flash-v2-5';
update public.pricing_rules set credits_per_unit = 3, provider_usd_per_unit = 0.01667, unit = '100chars', updated_at = now()
 where tool = 'model' and model_slug = 'eleven-v3';
update public.pricing_rules set credits_per_unit = 2, provider_usd_per_unit = 0.00667, unit = 'second', updated_at = now()
 where tool = 'model' and model_slug = 'eleven-sfx';
update public.pricing_rules set credits_per_unit = 4, provider_usd_per_unit = 0.025, unit = '10seconds', updated_at = now()
 where tool = 'model' and model_slug = 'eleven-music';

insert into public.admin_audit_log (actor_id, action, target_type, target_id, details, reason)
values (null, 'pricing.update', 'model', 'eleven-flash-v2-5,eleven-v3,eleven-sfx,eleven-music',
  '{"eleven-flash-v2-5":{"from":1,"to":2,"unit":"100chars","usd":{"from":0.004,"to":0.00833}},"eleven-v3":{"from":2,"to":3,"unit":"100chars","usd":{"from":0.008,"to":0.01667}},"eleven-sfx":{"from":"3/clip","to":"2/second","usd":{"from":"0.016/clip","to":"0.00667/second"}},"eleven-music":{"from":4,"to":4,"unit":"10seconds","usd":{"from":0.02,"to":0.025}}}',
  'Cost reconciliation after the staging test: ElevenLabs Starter ($5/30k credits), prices ≥ 2.5× cost (approved by owner)');
