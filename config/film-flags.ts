/**
 * The film switches that hide or show part of the film editor. One list for both sides:
 * the server decides each one per account (lib/server/film-flags.ts, the same check its API routes use) and sends
 * the answer in /api/me as `filmFlags`; the browser only reads that answer (components/film/use-film-feature.ts).
 * So a button is never shown where its API would refuse, and never hidden where the API would allow.
 * Tested in tests/unit/film-flags.test.ts. A new film switch is added here first.
 */
export const FILM_USER_FLAGS = [
  'film.chain_frames', 'film.director_panel', 'film.camera_combo', 'film.script_v2', 'film.cast', 'film.cost_plan',
  'film.edit', 'film.audio', 'film.sfx',
] as const;
export type FilmUserFlag = (typeof FILM_USER_FLAGS)[number];
export const isFilmUserFlag = (k: string): k is FilmUserFlag => (FILM_USER_FLAGS as readonly string[]).includes(k);
