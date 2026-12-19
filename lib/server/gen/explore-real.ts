import 'server-only';
import { createServiceClient } from '@/lib/supabase/admin';
import type { ExploreItem } from '@/lib/types';
import { GEN_BUCKET, signPaths } from './storage';

/**
 * Public gallery on Supabase (real mode): results their owners chose to publish (generations.published), by active
 * accounts only, newest or most liked first. Files are private: each item gets a short-lived signed link.
 * Likes, comments and follows are not live yet (their routes answer "coming soon").
 */
type Out = { kind?: string; path?: string; width?: number; height?: number; durationSec?: number };
type Row = { id: string; user_id: string; tool: string; model_slug: string | null; prompt: string; params: unknown; outputs: unknown; likes_count: number; created_at: string };
const COLS = 'id, user_id, tool, model_slug, prompt, params, outputs, likes_count, created_at';

async function authors(ids: string[]) {
  if (!ids.length) return new Map<string, { username: string; display_name: string }>();
  const { data } = await createServiceClient().from('profiles').select('user_id, username, display_name, status').in('user_id', ids).eq('status', 'active');
  return new Map((data ?? []).map((p) => [p.user_id, p]));
}

async function toItems(rows: Row[]): Promise<ExploreItem[]> {
  const who = await authors([...new Set(rows.map((r) => r.user_id))]);
  const firstOut = (r: Row) => (Array.isArray(r.outputs) ? (r.outputs[0] as Out | undefined) : undefined);
  const signed = await signPaths(GEN_BUCKET, rows.map((r) => firstOut(r)?.path ?? '').filter(Boolean), 3600);
  const out: ExploreItem[] = [];
  for (const r of rows) {
    const o = firstOut(r);
    const a = who.get(r.user_id);
    const url = o?.path ? signed.get(o.path) : undefined;
    if (!o || !a || !url) continue;
    const kind = o.kind === 'video' || o.kind === 'audio' ? o.kind : 'image';
    out.push({
      id: r.id, kind, title: r.prompt.split(/[,،.]/)[0].slice(0, 60), prompt: r.prompt, model: r.model_slug ?? '',
      params: r.params && typeof r.params === 'object' ? (r.params as Record<string, unknown>) : {},
      url, thumbUrl: kind === 'image' ? url : undefined, width: o.width ?? 1024, height: o.height ?? 1024, durationSec: o.durationSec,
      likes: r.likes_count, liked: false,
      author: { username: a.username, displayName: a.display_name, avatarSeed: a.username },
      createdAt: r.created_at, demo: false,
    });
  }
  return out;
}

export async function listExplore(sp: URLSearchParams) {
  const sb = createServiceClient();
  const limit = Math.min(100, Math.max(1, Number(sp.get('limit') ?? 40) || 40));
  const offset = Math.max(0, Number(sp.get('offset') ?? 0) || 0);
  if (sp.get('following') === '1') return { items: [] as ExploreItem[], total: 0 }; // follows are not live yet
  let q = sb.from('generations').select(COLS, { count: 'exact' }).eq('published', true).is('deleted_at', null).eq('status', 'succeeded');
  const author = sp.get('author');
  if (author) {
    const { data: p } = await sb.from('profiles').select('user_id').eq('username', author.toLowerCase()).eq('status', 'active').maybeSingle();
    if (!p) return { items: [], total: 0 };
    q = q.eq('user_id', p.user_id);
  }
  const model = sp.get('model'); if (model) q = q.eq('model_slug', model);
  const kind = sp.get('kind'); if (kind === 'image' || kind === 'video' || kind === 'audio') q = q.like('tool', `${kind}.%`);
  const term = sp.get('q')?.trim().slice(0, 80); if (term) q = q.ilike('prompt', `%${term.replace(/[%_\\]/g, (c) => `\\${c}`)}%`);
  q = sp.get('sort') === 'top' ? q.order('likes_count', { ascending: false }).order('created_at', { ascending: false }) : q.order('created_at', { ascending: false });
  const { data, count, error } = await q.range(offset, offset + limit - 1);
  if (error) throw error;
  return { items: await toItems((data ?? []) as Row[]), total: count ?? 0 };
}

export async function getExplore(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const sb = createServiceClient();
  const { data: g } = await sb.from('generations').select(COLS).eq('id', id).eq('published', true).is('deleted_at', null).eq('status', 'succeeded').maybeSingle();
  if (!g) return null;
  const [item] = await toItems([g as Row]);
  if (!item) return null;
  const { data: more } = await sb.from('generations').select(COLS).eq('user_id', g.user_id).eq('published', true).is('deleted_at', null).eq('status', 'succeeded').neq('id', id).order('created_at', { ascending: false }).limit(6);
  return { item, comments: [], more: await toItems((more ?? []) as Row[]) };
}
