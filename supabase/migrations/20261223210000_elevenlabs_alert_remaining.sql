-- ElevenLabs: alert the admin once per billing cycle when fewer than this many credits remain
-- (owner's rule, 2026-12-23: tell me as soon as fewer than 8,000 are left). Additive only.
insert into public.app_settings (key, value, description) values
  ('elevenlabs.alert_remaining', '8000', 'Alert the admin (once per billing cycle, emailed) when fewer than this many ElevenLabs credits remain. Audio jobs the plan cannot cover are refused up front; the customer is never charged.')
on conflict (key) do nothing;
