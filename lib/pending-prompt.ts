/**
 * The idea a visitor typed on the home page before having an account. Saved in this browser when they press
 * Generate, so it survives signup, email confirmation (even in another tab) and onboarding; the app then opens
 * the same studio with the same text. Kept 24 hours, used once. Pure helpers are tested.
 */
export type PendingKind = 'image' | 'video';
/** The settings of a gallery example ("Try the same idea"): only short, plain values travel. */
export interface PendingOpts { model?: string; ar?: string; res?: string; dur?: string }
export interface PendingPrompt { kind: PendingKind; prompt: string; at: number; opts?: PendingOpts }
const OPT = /^[a-z0-9.:-]{1,40}$/i;
export function cleanOpts(o: unknown): PendingOpts | undefined {
  if (!o || typeof o !== 'object') return undefined;
  const out: PendingOpts = {};
  for (const k of ['model', 'ar', 'res', 'dur'] as const) {
    const v = (o as Record<string, unknown>)[k];
    if (typeof v === 'string' && OPT.test(v)) out[k] = v;
    else if (typeof v === 'number' && Number.isFinite(v)) out[k] = String(v);
  }
  return Object.keys(out).length ? out : undefined;
}
export const PENDING_KEY = 'vinom:pending-prompt';
export const PENDING_TTL_MS = 24 * 3600_000;

export function parsePending(raw: string | null, now: number): PendingPrompt | null {
  if (!raw) return null;
  try {
    const p = JSON.parse(raw) as Partial<PendingPrompt>;
    if ((p.kind !== 'image' && p.kind !== 'video') || typeof p.prompt !== 'string' || !p.prompt.trim() || typeof p.at !== 'number') return null;
    if (now - p.at > PENDING_TTL_MS || p.at > now + 60_000) return null;
    const opts = cleanOpts(p.opts);
    return { kind: p.kind, prompt: p.prompt.slice(0, 2000), at: p.at, ...(opts ? { opts } : {}) };
  } catch { return null; }
}

/** Where the idea is generated: the studio with the text filled in. */
export const studioHref = (p: Pick<PendingPrompt, 'kind' | 'prompt' | 'opts'>) => {
  const q = new URLSearchParams();
  const o = cleanOpts(p.opts);
  if (o?.model) q.set('model', o.model);
  q.set('prompt', p.prompt);
  if (o?.ar) q.set('ar', o.ar);
  if (o?.res) q.set('res', o.res);
  if (o?.dur) q.set('dur', o.dur);
  q.set('from', 'home');
  return `/app/${p.kind}?${q.toString().replace(/\+/g, '%20')}`;
};

const store = () => (typeof window !== 'undefined' ? window.localStorage : null);
export function savePending(kind: PendingKind, prompt: string, opts?: PendingOpts) {
  try { store()?.setItem(PENDING_KEY, JSON.stringify({ kind, prompt: prompt.slice(0, 2000), at: Date.now(), ...(cleanOpts(opts) ? { opts: cleanOpts(opts) } : {}) })); } catch { /* private mode: the link still carries the text */ }
}
export function peekPending(): PendingPrompt | null {
  try { return parsePending(store()?.getItem(PENDING_KEY) ?? null, Date.now()); } catch { return null; }
}
export function clearPending() {
  try { store()?.removeItem(PENDING_KEY); } catch { /* nothing to clear */ }
}
