-- film.sfx (film phase 2, part 3): a sound effect per shot in «صوت الفيلم». Closed: off for everyone, rollout 0.
-- Additive only. The flag is read by lib/server/film-flags.ts (filmSfxAllowed = film.audio && film.sfx).
insert into public.feature_flags (key, enabled, rollout_pct, description)
values ('film.sfx', false, 0, 'Film: a sound effect per shot (off by default per shot, total shown before making, ducked under the narrator)')
on conflict (key) do nothing;
