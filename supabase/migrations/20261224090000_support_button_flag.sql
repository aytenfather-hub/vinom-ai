-- Floating «Help» button on the public pages: the support assistant, the help centre and the contact form one tap
-- away. Off until tested on the live site. Additive only.
insert into public.feature_flags (key, description, enabled, rollout_pct) values
  ('support.button', 'Public pages: floating Help button (assistant, help centre, contact the team)', false, 100)
on conflict (key) do nothing;
