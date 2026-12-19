-- Night (Part C): flags for «تلقائي ✨», «قارن» and the public model pages. All OFF; opened from admin after a real test.
insert into public.feature_flags (key, description, enabled, rollout_pct) values
  ('studio.auto_pick', 'تلقائي ✨: Claude Haiku picks the model for a request and explains why, with the price', false, 0),
  ('studio.compare',   'قارن: run the same request on 2–4 models side by side', false, 0),
  ('models.pages',     'Public page per model (/ar/models/<slug>, /en/models/<slug>) with real examples and a Try button', false, 0)
on conflict (key) do nothing;
