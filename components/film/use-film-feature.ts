'use client';
import { useFeature } from '@/lib/api/catalog';
import { useMe } from '@/lib/api/hooks';

/** Film phase-1 switches: on for admins always (testing on staging), for an account on the switch's own list (a test
 * account on staging), and for customers once the switch is on. */
export function useFilmFeature(key: 'film.chain_frames' | 'film.director_panel' | 'film.camera_combo' | 'film.script_v2' | 'film.cast' | 'film.cost_plan' | 'film.edit') {
  const on = useFeature(key);
  const { data: me } = useMe();
  return on || me?.user.role === 'admin' || (me?.flags ?? []).includes(key);
}
