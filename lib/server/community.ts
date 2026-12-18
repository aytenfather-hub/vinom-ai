import 'server-only';
import { isRealData } from '@/lib/env';
import { getDb } from './db';
import { publishedGenerations, toExploreItem } from './explore';
import type { ExploreItem } from '@/lib/types';

/** Same filtering as GET /api/explore — used by server components for the first page (no client round-trip). */
export function queryExplore(f: { kind?: string; model?: string; sort?: string; q?: string; limit?: number; offset?: number }, viewerId?: string) {
  let items = publishedGenerations().map((g) => toExploreItem(g, viewerId)).filter((x): x is ExploreItem => x !== null);
  if (f.kind) items = items.filter((i) => i.kind === f.kind);
  if (f.model) items = items.filter((i) => i.model === f.model);
  const q = f.q?.toLowerCase();
  if (q) items = items.filter((i) => i.prompt.toLowerCase().includes(q));
  items.sort((a, b) => (f.sort === 'top' ? b.likes - a.likes : b.createdAt.localeCompare(a.createdAt)));
  const offset = f.offset ?? 0;
  return { items: items.slice(offset, offset + (f.limit ?? 24)), total: items.length };
}

/** A single public item (published, not deleted, author active) or null. */
export function getExploreItem(id: string, viewerId?: string) {
  const g = publishedGenerations().find((x) => x.id === id);
  return g ? toExploreItem(g, viewerId) : null;
}

/** "More like this": same kind, prefer same model, then same author, then most liked. */
export function relatedExplore(item: ExploreItem, viewerId?: string, limit = 8) {
  const all = publishedGenerations().filter((g) => g.id !== item.id).map((g) => toExploreItem(g, viewerId)).filter((x): x is ExploreItem => x !== null);
  const score = (x: ExploreItem) => (x.kind === item.kind ? 4 : 0) + (x.model === item.model ? 3 : 0) + (x.author.username === item.author.username ? 1 : 0) + x.likes / 10_000;
  return all.sort((a, b) => score(b) - score(a)).slice(0, limit);
}

/** Public creator cards (seeded community users) for /creators. */
export function featuredCreators(limit = 6) {
  if (isRealData()) return [];
  const db = getDb();
  const counts = new Map<string, number>();
  const covers = new Map<string, { url: string; kind: string }>();
  for (const g of publishedGenerations()) {
    counts.set(g.userId, (counts.get(g.userId) ?? 0) + 1);
    const o = g.outputs[0];
    if (o && o.kind !== 'audio' && !covers.has(g.userId)) covers.set(g.userId, { url: o.thumbUrl ?? o.url, kind: o.kind });
  }
  return [...db.profiles.values()]
    .filter((p) => db.users.get(p.userId)?.role === 'user' && db.users.get(p.userId)?.status === 'active' && p.userId.startsWith('u_c'))
    .map((p) => ({ username: p.username, displayName: p.displayName, avatarSeed: p.avatarSeed, followers: p.followers, likes: p.likes, works: counts.get(p.userId) ?? 0, cover: covers.get(p.userId)?.url ?? null }))
    .sort((a, b) => b.followers - a.followers)
    .slice(0, limit);
}
