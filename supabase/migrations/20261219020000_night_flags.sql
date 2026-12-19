-- Night features: every one off by default (the live site is unchanged until the owner turns a flag on).
insert into public.feature_flags (key, description, enabled, rollout_pct) values
  ('gen.watermark',      'Free plan: small VINOM watermark burned into images/videos on the server', false, 0),
  ('ui.motion',          'Motion layer: sparks, tilt, spotlight, magnetic buttons, smooth scroll', false, 0),
  ('ui.real_media',      'Real generated showcase media instead of placeholder art', false, 0),
  ('brain.library',      'One brain: unified asset library with "use in…"', false, 0),
  ('brain.brand_kit',    'One brain: brand kit (logo, colours, fonts, tone, voice)', false, 0),
  ('brain.preferences',  'One brain: learned preferences page (view and clear)', false, 0),
  ('brain.next_step',    'One brain: next-step suggestions after a result', false, 0),
  ('fonts.library',      'Font library: Arabic/English OFL fonts, pairs, text layers', false, 0),
  ('studio.songs',       'Songs studio (MiniMax music on Replicate + lyrics by Claude Haiku)', false, 0),
  ('studio.video_editor','Video editor v1 (timeline, in-browser export)', false, 0),
  ('studio.brand',       'Brand identity studio v1', false, 0)
on conflict (key) do nothing;
