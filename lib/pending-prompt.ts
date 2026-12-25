/**
 * The idea a visitor typed on the home page before having an account. Saved in this browser when they press
 * Generate, so it survives signup, email confirmation (even in another tab) and onboarding; the app then opens
 * the same studio with the same text. Kept 24 hours, used once. Pure helpers are tested.
 */
export type PendingKind = 'image' | 'video';
export interface PendingPrompt { kind: PendingKind; prompt: string; at: number }
export const PENDING_KEY = 'vinom:pending-prompt';
export const PENDING_TTL_MS = 24 * 3600_000;

export function parsePending(raw: string | null, now: number): PendingPrompt | null {
  if (!raw) return null;
  try {
    const p = JSON.parse(raw) as Partial<PendingPrompt>;
    if ((p.kind !== 'image' && p.kind !== 'video') || typeof p.prompt !== 'string' || !p.prompt.trim() || typeof p.at !== 'number') return null;
    if (now - p.at > PENDING_TTL_MS || p.at > now + 60_000) return null;
    return { kind: p.kind, prompt: p.prompt.slice(0, 2000), at: p.at };
  } catch { return null; }
}

/** Where the idea is generated: the studio with the text filled in. */
export const studioHref = (p: Pick<PendingPrompt, 'kind' | 'prompt'>) => `/app/${p.kind}?prompt=${encodeURIComponent(p.prompt)}&from=home`;

const store = () => (typeof window !== 'undefined' ? window.localStorage : null);
export function savePending(kind: PendingKind, prompt: string) {
  try { store()?.setItem(PENDING_KEY, JSON.stringify({ kind, prompt: prompt.slice(0, 2000), at: Date.now() })); } catch { /* private mode: the link still carries the text */ }
}
export function peekPending(): PendingPrompt | null {
  try { return parsePending(store()?.getItem(PENDING_KEY) ?? null, Date.now()); } catch { return null; }
}
export function clearPending() {
  try { store()?.removeItem(PENDING_KEY); } catch { /* nothing to clear */ }
}
