import 'server-only';
import type { User } from '@/lib/types';
import { FILM_LIVE_FLAG } from '@/lib/film-shot';
import { FILM_USER_FLAGS, type FilmUserFlag } from '@/config/film-flags';
import { liveOrAdmin } from './gen/characters-gate';

/**
 * The one server answer for each film switch (config/film-flags.ts): an admin, or the switch is on for this account
 * (on for everyone, the rollout share, or this account on the site's list). The API routes call these same
 * functions, and /api/me sends their answers to the browser, so the two sides cannot disagree.
 */
export const filmOpenFor = (user: User) => liveOrAdmin(FILM_LIVE_FLAG, user);

/** «اجمع الفيلم» needs the studio open for this account (film.live) and its own switch (film.edit). */
export async function filmEditAllowed(user: User) {
  return (await filmOpenFor(user)) && (await liveOrAdmin('film.edit', user));
}

/** The film's sound (music, narrator, levels) is part of joining it: film.edit too, then its own switch film.audio. */
export async function filmAudioAllowed(user: User) {
  return (await filmEditAllowed(user)) && (await liveOrAdmin('film.audio', user));
}

/** Sound effects per shot are part of the film's sound: film.audio too, then their own switch film.sfx. */
export async function filmSfxAllowed(user: User) {
  return (await filmAudioAllowed(user)) && (await liveOrAdmin('film.sfx', user));
}

/** The check behind one film switch: the exact function its API route uses. */
export function filmFlagCheck(key: FilmUserFlag): (user: User) => Promise<boolean> {
  if (key === 'film.edit') return filmEditAllowed;
  if (key === 'film.audio') return filmAudioAllowed;
  if (key === 'film.sfx') return filmSfxAllowed;
  return (user) => liveOrAdmin(key, user);
}

/** Every film switch that is on for this account (sent in /api/me as filmFlags). */
export async function filmFlagsFor(user: User): Promise<FilmUserFlag[]> {
  const on = await Promise.all(FILM_USER_FLAGS.map((k) => filmFlagCheck(k)(user).catch(() => false)));
  return FILM_USER_FLAGS.filter((_, i) => on[i]);
}
