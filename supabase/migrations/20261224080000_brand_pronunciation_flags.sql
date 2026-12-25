-- How VINOM is said. Two switches, off until tested on the live site with the site's own ElevenLabs key:
--  audio.pronunciation: every text-to-speech call carries our ElevenLabs pronunciation dictionary
--    ("VINOM brand": VINOM → "Veenom"), so it is never read as "Venom".
--  audio.dub_keyterms: dubs into Latin-script languages go through an ElevenLabs dubbing project with the key
--    term VINOM (dubbing cannot take a dictionary), so the brand is not translated as "Venom".
-- Additive only.
insert into public.feature_flags (key, description, enabled, rollout_pct) values
  ('audio.pronunciation', 'Speech: VINOM pronunciation dictionary on every text-to-speech call', false, 100),
  ('audio.dub_keyterms', 'Dubbing: protect the brand name with key terms (ElevenLabs dubbing project)', false, 100)
on conflict (key) do nothing;
