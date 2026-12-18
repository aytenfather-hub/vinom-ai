-- =====================================================================================
-- ElevenLabs monthly credits (Starter: 30,000). The server reads the balance from ElevenLabs (free call),
-- keeps the snapshot in providers.config.quota and raises admin alerts:
--   provider_quota_near       warning   at elevenlabs.alert_pct (80%) — once per billing cycle, emailed
--   provider_quota_exhausted  critical  credits used up: audio models pause by themselves, users are not charged
--   provider_quota_unreadable warning   the API key lacks the "User → Read" permission
-- =====================================================================================
insert into public.app_settings (key, value, description) values
  ('elevenlabs.alert_pct', '80', 'Alert the admin when this % of the ElevenLabs monthly credits is used. Audio pauses by itself at 100%.')
on conflict (key) do nothing;

comment on column public.providers.config is
  'Non-secret config only (secrets live in env). elevenlabs: {quota: {used, limit, remaining, pct, resetAt, tier, exhausted, checkedAt, error}} — written by the server.';
