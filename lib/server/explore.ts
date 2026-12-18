import 'server-only';
import { isRealData } from '@/lib/env';
import { getDb } from './db';
import type { ExploreItem, Generation } from '@/lib/types';

export function toExploreItem(g: Generation, viewerId?: string): ExploreItem | null {
  const db = getDb();
  const o = g.outputs[0];
  const prof = db.profiles.get(g.userId);
  if (!o || !prof) return null;
  let likes = 0;
  for (const k of db.likes) if (k.endsWith(`:${g.id}`)) likes++;
  const h = [...g.id].reduce((s, c) => s + c.charCodeAt(0), 0);
  return {
    id: g.id, kind: o.kind, title: g.prompt.split(/[,،.]/)[0].slice(0, 60), prompt: g.prompt, model: g.model, params: g.params,
    url: o.url, thumbUrl: o.thumbUrl, width: o.width ?? 1024, height: o.height ?? 1024, durationSec: o.durationSec,
    likes: likes + (h % 400) + 12, liked: viewerId ? db.likes.has(`${viewerId}:${g.id}`) : false,
    author: { username: prof.username, displayName: prof.displayName, avatarSeed: prof.avatarSeed },
    createdAt: g.createdAt, demo: true,
  };
}

/** Real-data mode: the public gallery moves to the database in step 2.8; until then it is empty, never demo content. */
export function publishedGenerations() {
  if (isRealData()) return [];
  const db = getDb();
  return [...db.generations.values()].filter((g) => g.published && g.status === 'succeeded' && !g.deletedAt && db.users.get(g.userId)?.status === 'active');
}
