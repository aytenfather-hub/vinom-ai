import type { QueryClient } from '@tanstack/react-query';
import type { Generation, Me } from '@/lib/types';
import type { GenerationFilters } from './hooks';

/**
 * Keeping cached generation lists right without refetching them whole:
 *  - a new generation is put at the top of every cached list it belongs to (and only those);
 *  - a status/output change is patched into the lists that already hold it;
 *  - a list we cannot judge (search text, date range, an edit tool of unknown kind) is refetched alone.
 */

type List = { items: Generation[]; total: number };

/** image / video / audio from the tool name (the same families the studios list) */
export function generationKind(g: Pick<Generation, 'tool' | 'outputs'>): 'image' | 'video' | 'audio' | null {
  const out = g.outputs?.[0]?.kind;
  if (out === 'image' || out === 'video' || out === 'audio') return out;
  const t = g.tool ?? '';
  if (/^(image|character)\./.test(t)) return 'image';
  if (/^(video|mstudio|film|lipsync|motion)\./.test(t)) return 'video';
  if (/^(audio|song|songs|voice|tts)\./.test(t)) return 'audio';
  return null;
}

/** true: belongs to the list; false: does not; null: cannot tell here (refetch that list) */
export function listAccepts(f: GenerationFilters & { from?: string; to?: string }, g: Generation): boolean | null {
  if (f.q || f.from || f.to) return null;
  if (f.tool && g.tool !== f.tool) return false;
  if (f.toolPrefix && !(g.tool ?? '').startsWith(f.toolPrefix)) return false;
  if (f.status && g.status !== f.status) return false;
  if (f.model && g.model !== f.model) return false;
  if (f.favorite && !g.favorite) return false;
  if (f.projectId && g.projectId !== f.projectId) return false;
  if (f.kind) {
    const k = generationKind(g);
    if (k === null) return null;
    if (k !== f.kind) return false;
  }
  return true;
}

function eachList(qc: QueryClient, fn: (filters: GenerationFilters, list: List, key: readonly unknown[]) => void) {
  for (const [key, data] of qc.getQueriesData<List>({ queryKey: ['generations'] })) {
    if (!data || !Array.isArray(data.items)) continue;
    fn((key[1] ?? {}) as GenerationFilters, data, key);
  }
}

/** A generation the user just started: on top of the lists it belongs to, nothing else refetched. */
export function insertGeneration(qc: QueryClient, g: Generation) {
  qc.setQueryData(['generation', g.id], g);
  eachList(qc, (f, list, key) => {
    if (list.items.some((x) => x.id === g.id)) return patchList(qc, key, g);
    const ok = listAccepts(f, g);
    if (ok === null) { qc.invalidateQueries({ queryKey: key, exact: true }); return; }
    if (!ok) return;
    const limit = typeof f.limit === 'number' ? f.limit : Infinity;
    qc.setQueryData<List>(key, { items: [g, ...list.items].slice(0, limit), total: list.total + 1 });
  });
}

function patchList(qc: QueryClient, key: readonly unknown[], g: Generation) {
  qc.setQueryData<List>(key, (old) => (old ? { ...old, items: old.items.map((x) => (x.id === g.id ? g : x)) } : old));
}

/** A newer state of a generation (status, progress, outputs): patched where it is listed. */
export function patchGeneration(qc: QueryClient, g: Generation) {
  qc.setQueryData(['generation', g.id], g);
  eachList(qc, (f, list, key) => {
    if (list.items.some((x) => x.id === g.id)) {
      // a status filter it no longer matches (e.g. "running") → that list refetches
      if (f.status && f.status !== g.status) qc.invalidateQueries({ queryKey: key, exact: true });
      else patchList(qc, key, g);
    }
  });
}

/**
 * The server holds a job's cost from the balance at creation (refunded if it fails), so the header can show the
 * new balance at once: the server's own cost from the response, never a client estimate. /api/me confirms it.
 */
export function holdCredits(qc: QueryClient, cost: number) {
  if (!(cost > 0)) return;
  qc.setQueryData<Me | null>(['me'], (me) => (me ? { ...me, wallet: { ...me.wallet, balance: Math.max(0, me.wallet.balance - cost) } } : me));
}
