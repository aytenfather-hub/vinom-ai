-- Video editor: «Try a sample» uses our own reviewed sample as it is (no copy into the library, no safety scan),
-- because trimming, text and export all happen in the browser. The copy is made only when subtitles are asked for.
-- Additive: one new switch, on.
insert into public.feature_flags (key, description, enabled, rollout_pct)
values ('editor.samples_direct', 'Video editor: use VINOM samples as they are; copy to the library only for subtitles', true, 100)
on conflict (key) do nothing;
