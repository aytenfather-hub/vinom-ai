-- Features a customer could see that do not run for real yet. Each stays hidden on the site (card, link, menu,
-- studio option, page, llms.txt) until its flag is on (config/availability READY_FLAGS). Additive only.
insert into public.feature_flags (key, description, enabled, rollout_pct) values
  ('ready.video_edit', 'Show Edit Video (extend, replace, background, voice, fps, resolution). Turn on only once video.edit runs for real; lip sync is separate (studio.lipsync)', false, 0),
  ('ready.edit_stabilize', 'Show the Stabilize edit tool. Turn on only once it runs on a real provider', false, 0),
  ('ready.edit_color', 'Show the Color Grade edit tool. Turn on only once it runs on a real provider', false, 0),
  ('ready.edit_reframe', 'Show the Reframe to 9:16 edit tool. Turn on only once it runs on a real provider', false, 0),
  ('ready.edit_compress', 'Show the Compress Video edit tool. Turn on only once it runs on a real provider', false, 0),
  ('ready.developers', 'Show /developers, the API help article, the plan API line and the enterprise API card. Turn on only once the public API and customer API keys work', false, 0),
  ('ready.referral', 'Show /referral and its footer link. Turn on only once ?ref= links give the referral credits', false, 0),
  ('ready.creators_apply', 'Show the online creator application form on /creators (off: people apply by email). Turn on only once /api/creators/apply stores applications', false, 0)
on conflict (key) do nothing;
