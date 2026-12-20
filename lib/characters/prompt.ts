/**
 * Characters in prompts: `@handle` names one of the user's saved characters. The server adds that
 * character's own photos as reference images and tells the model which images show whom.
 * Pure functions (no I/O) so the rules are unit-tested.
 */
export const HANDLE_RE = /^[a-z0-9_]{2,24}$/;
export const MENTION_RE = /(?<![\w@])@([a-z0-9_]{2,24})(?![a-z0-9_])/gi;
export const hasMention = (prompt: string) => [...prompt.matchAll(MENTION_RE)].length > 0;

/** Image models that take several reference photos, and how many each takes per request. */
export const CHARACTER_REF_CAP: Record<string, number> = { 'nano-banana': 3, 'nano-banana-3': 10, 'seedream-4': 10 };
/** Photos of one character sent per request (more photos → steadier likeness, up to this). */
export const PHOTOS_PER_CHARACTER = 4;

export interface CharRef { handle: string; name: string; description: string; assetIds: string[] }
export type RefPlan = { ok: true; picks: string[][] } | { ok: false; code: 'character_model' | 'too_many_refs'; message: string };

/** How many photos of each character fit next to the user's own references on this model. */
export function planCharacterRefs(model: string, chars: CharRef[], userRefs: number): RefPlan {
  const cap = CHARACTER_REF_CAP[model];
  if (!cap) return { ok: false, code: 'character_model', message: 'Characters work with Nano Banana, Nano Banana 3 or Seedream 4. Pick one of them.' };
  const room = cap - userRefs;
  if (room < chars.length) return { ok: false, code: 'too_many_refs', message: `This model takes ${cap} reference images in all. Remove a reference or a character.` };
  const per = Math.min(PHOTOS_PER_CHARACTER, Math.floor(room / chars.length));
  return { ok: true, picks: chars.map((c) => c.assetIds.slice(0, per)) };
}

const range = (a: number, b: number) => (a === b ? `image ${a}` : `images ${a}–${b}`);

/**
 * The prompt the model sees: each @handle becomes the character's name, then one line per character
 * saying which reference images show that person and to keep their likeness. Character photos come
 * first in the inputs, the user's own references after them.
 */
export function characterPrompt(prompt: string, chars: CharRef[], counts: number[], userRefs: number): string {
  const byHandle = new Map(chars.map((c) => [c.handle.toLowerCase(), c.name]));
  const text = prompt.replace(MENTION_RE, (m, h: string) => byHandle.get(h.toLowerCase()) ?? m);
  const lines: string[] = [];
  let at = 1;
  chars.forEach((c, i) => {
    const n = counts[i] ?? 0;
    if (!n) return;
    const desc = c.description.trim() ? ` (${c.description.trim().slice(0, 200)})` : '';
    lines.push(`Reference ${range(at, at + n - 1)} ${n === 1 ? 'shows' : 'show'} ${c.name}${desc}: keep ${c.name}'s face, facial features, skin tone, hair and build exactly as in those photos.`);
    at += n;
  });
  if (userRefs > 0 && lines.length) lines.push(userRefs === 1 ? `Reference image ${at} is another reference for the scene.` : `Reference ${range(at, at + userRefs - 1)} are other references for the scene.`);
  return lines.length ? `${text}\n\n${lines.join(' ')}` : text;
}
