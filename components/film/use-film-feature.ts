'use client';
import { useFeature } from '@/lib/api/catalog';
import { useMe } from '@/lib/api/hooks';
import type { FilmUserFlag } from '@/config/film-flags';
import type { Me } from '@/lib/types';

/**
 * Is a film switch on for this account? On the real site the server has already decided, with the very check its
 * API uses (lib/server/film-flags.ts), and sent the answer in /api/me: the browser only reads it, so a button is
 * shown exactly where the API allows it. Demo mode (no filmFlags) keeps the old reading.
 * Pure so the test can compare it with the server (tests/unit/film-flags.test.ts).
 */
export function filmFeatureFrom(key: FilmUserFlag, me: Pick<Me, 'filmFlags' | 'flags'> & { user?: { role?: string } } | null | undefined, catalogOn: boolean): boolean {
  if (me?.filmFlags) return me.filmFlags.includes(key);
  return catalogOn || me?.user?.role === 'admin' || (me?.flags ?? []).includes(key);
}

export function useFilmFeature(key: FilmUserFlag) {
  const on = useFeature(key);
  const { data: me } = useMe();
  return filmFeatureFrom(key, me, on);
}
