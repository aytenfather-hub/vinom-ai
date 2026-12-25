/**
 * Film Studio · camera moves (flag film.camera_combo). Up to three moves in one shot become one English sentence the
 * video model follows ("The camera orbits the subject while tilting up and slowly pushing in"). Moves that cannot
 * happen together are refused with a reason. Shared by the browser and the server.
 */
import { CAMERA_MOVES, type CameraMove } from '@/components/film/types';

export const MAX_MOVES = 3;

/** verb phrases: the first move leads ("The camera …"), the others join with "while …ing" */
const LEAD: Record<CameraMove, string> = {
  static: 'The camera holds a locked-off static frame',
  'dolly-in': 'The camera dollies slowly in toward the subject',
  'dolly-out': 'The camera dollies slowly back away from the subject',
  orbit: 'The camera orbits around the subject',
  crane: 'The camera cranes up from low to a high angle',
  handheld: 'The camera is handheld with natural subtle shake',
  'whip-pan': 'The camera whip-pans fast to the next point of interest',
  tracking: 'The camera tracks alongside the moving subject',
  'push-in': 'The camera pushes in slowly for emphasis',
  'tilt-up': 'The camera tilts up to reveal what is above',
  zoom: 'The lens zooms in smoothly',
  fpv: 'An FPV drone camera flies fast and close through the scene',
  'pan-left': 'The camera pans left across the scene',
  'pan-right': 'The camera pans right across the scene',
  'tilt-down': 'The camera tilts down to reveal what is below',
  'truck-left': 'The camera trucks sideways to the left',
  'truck-right': 'The camera trucks sideways to the right',
  'dolly-zoom': 'The camera performs a dolly zoom, the background stretching while the subject stays the same size',
  'crash-zoom': 'The lens crash-zooms in suddenly',
  overhead: 'The camera looks straight down from overhead',
};
const WITH: Record<CameraMove, string> = {
  static: 'holding still',
  'dolly-in': 'slowly dollying in',
  'dolly-out': 'slowly dollying back',
  orbit: 'orbiting the subject',
  crane: 'craning up',
  handheld: 'with a subtle handheld shake',
  'whip-pan': 'whip-panning',
  tracking: 'tracking the subject',
  'push-in': 'slowly pushing in',
  'tilt-up': 'tilting up',
  zoom: 'zooming in',
  fpv: 'flying like an FPV drone',
  'pan-left': 'panning left',
  'pan-right': 'panning right',
  'tilt-down': 'tilting down',
  'truck-left': 'trucking left',
  'truck-right': 'trucking right',
  'dolly-zoom': 'with a dolly-zoom effect',
  'crash-zoom': 'crash-zooming in',
  overhead: 'from a top-down angle',
};

/** pairs that cannot happen at the same time */
const CLASH: [CameraMove, CameraMove][] = [
  ['dolly-in', 'dolly-out'], ['pan-left', 'pan-right'], ['tilt-up', 'tilt-down'], ['truck-left', 'truck-right'],
  ['zoom', 'dolly-zoom'], ['crash-zoom', 'zoom'], ['crash-zoom', 'dolly-zoom'], ['push-in', 'dolly-out'], ['fpv', 'handheld'], ['overhead', 'crane'],
];
export const clashOf = (a: CameraMove, b: CameraMove) => CLASH.some(([x, y]) => (x === a && y === b) || (x === b && y === a));

/** only known moves, no repeats, at most three; `static` alone or not at all */
export function cleanMoves(list: unknown): CameraMove[] {
  const known = (Array.isArray(list) ? list : []).filter((m): m is CameraMove => (CAMERA_MOVES as readonly unknown[]).includes(m));
  const uniq = [...new Set(known)];
  const moving = uniq.filter((m) => m !== 'static');
  return moving.length ? moving.slice(0, MAX_MOVES) : uniq.length ? ['static'] : [];
}

/**
 * Adding `move` to `current`: the new list, or why not. `static` replaces everything; a clash or a fourth move is
 * refused (the person removes one first). Removing is always allowed.
 */
export function toggleMove(current: CameraMove[], move: CameraMove): { ok: true; moves: CameraMove[] } | { ok: false; reason: 'max' | 'clash'; with?: CameraMove } {
  const cur = cleanMoves(current);
  if (cur.includes(move)) {
    const next = cur.filter((m) => m !== move);
    return { ok: true, moves: next.length ? next : ['static'] };
  }
  if (move === 'static') return { ok: true, moves: ['static'] };
  const moving = cur.filter((m) => m !== 'static');
  const clash = moving.find((m) => clashOf(m, move));
  if (clash) return { ok: false, reason: 'clash', with: clash };
  if (moving.length >= MAX_MOVES) return { ok: false, reason: 'max' };
  return { ok: true, moves: [...moving, move] };
}

/** "The camera orbits around the subject while tilting up and slowly pushing in." ('' for no moves) */
export function cameraSentence(list: CameraMove[]): string {
  const m = cleanMoves(list);
  if (!m.length) return '';
  const [first, ...rest] = m;
  if (!rest.length) return `${LEAD[first]}.`;
  const tail = rest.map((x) => WITH[x]);
  return `${LEAD[first]} while ${tail.length === 1 ? tail[0] : `${tail.slice(0, -1).join(', ')} and ${tail[tail.length - 1]}`}.`;
}
