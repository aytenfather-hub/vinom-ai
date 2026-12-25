-- Ad and analytics tracking (GA4, Google Ads, Meta Pixel; components/consent/ad-tracking.tsx). Nothing loads without
-- the visitor's cookie choice and the IDs in Hostinger env. OFF until the owner adds the IDs and approves the
-- matching Cookie and Privacy Policy text. Additive: one switch.
insert into public.feature_flags (key, description, enabled, rollout_pct) values
  ('ads.tracking', 'Load GA4 / Google Ads / Meta Pixel for visitors who accepted those cookies (needs the IDs in Hostinger env)', false, 100)
on conflict (key) do nothing;
