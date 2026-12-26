-- Film phase 2, part 2: the film's sound (music, narrator, levels, on-screen words). Additive only.
-- The switch starts closed; admins can use it before, and test accounts through feature_flag_users on staging.
-- Music and narrator lines are ordinary generations (audio.music, audio.tts): charged by start_generation with
-- quote() and refunded on failure like every other generation. Joining the film stays free.
insert into public.feature_flags (key, enabled, rollout_pct, description)
values ('film.audio', false, 0, 'Film Studio: music, narrator per scene, sound levels and on-screen narrator words when joining the film')
on conflict (key) do nothing;
