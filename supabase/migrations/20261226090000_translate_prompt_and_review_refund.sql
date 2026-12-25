-- Arabic descriptions for picture/video models that do not read Arabic are translated to English in the background
-- (Claude Haiku, about $0.00007 each, inside the daily Claude cap). The customer keeps seeing their own words.
-- And a result the reviewer rejects twice is never delivered: the generation fails and every credit comes back.
-- Only code that reads these keys acts on them (the live site's current build does not). Additive.
insert into public.feature_flags (key, description, enabled, rollout_pct)
values
  ('studio.translate_prompt', 'Arabic description → English in the background before a picture/video model that does not read Arabic', true, 100),
  ('reviewer.refund_on_fail', 'A result the reviewer rejects twice is not delivered: full refund and a clear message', true, 100)
on conflict (key) do nothing;
