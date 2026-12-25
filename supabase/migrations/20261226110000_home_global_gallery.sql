-- Home gallery and the apps page's top row mix in worldwide results (our own Kling clips, already public for the
-- tool cards), next to the Gulf-themed ones. No new generation. Additive: one new switch, on.
insert into public.feature_flags (key, description, enabled, rollout_pct)
values ('home.global_gallery', 'Home gallery + apps top row: worldwide examples from our existing results, honest heading', true, 100)
on conflict (key) do nothing;
