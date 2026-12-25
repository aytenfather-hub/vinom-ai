/**
 * Film Studio → video editor: the finished shots, in storyboard order, handed over in this browser tab only
 * (sessionStorage, read once). The links are the person's own generation outputs, fetched from their own
 * generations list a moment before; the editor plays them through its same-site media route.
 */
export interface HandoffClip { id: string; url: string; thumbUrl?: string; durationSec?: number; name?: string }
const KEY = 'vinom.editor.handoff';
const MAX = 40;

export function saveHandoff(clips: HandoffClip[], store: Pick<Storage, 'setItem'> = sessionStorage) {
  store.setItem(KEY, JSON.stringify({ at: Date.now(), clips: clips.slice(0, MAX) }));
}

/** read and clear; older than 10 minutes or malformed → nothing */
export function takeHandoff(store: Pick<Storage, 'getItem' | 'removeItem'> = sessionStorage, now = Date.now()): HandoffClip[] {
  const raw = store.getItem(KEY);
  store.removeItem(KEY);
  if (!raw) return [];
  try {
    const v = JSON.parse(raw) as { at?: number; clips?: unknown };
    if (typeof v.at !== 'number' || now - v.at > 10 * 60_000 || !Array.isArray(v.clips)) return [];
    return v.clips
      .filter((c): c is HandoffClip => !!c && typeof c === 'object' && typeof (c as HandoffClip).id === 'string' && typeof (c as HandoffClip).url === 'string' && /^(https:|\/)/.test((c as HandoffClip).url))
      .slice(0, MAX);
  } catch {
    return [];
  }
}
