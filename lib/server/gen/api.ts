import 'server-only';
import { createServiceClient } from '@/lib/supabase/admin';
import { toGenerations, toolsOfKind } from './engine';

/** GET /api/generations (real): the caller's own rows only, newest first, signed output URLs. */
export async function listGenerations(userId: string, sp: URLSearchParams) {
  const limit = Math.min(200, Math.max(1, Number(sp.get('limit') ?? 60) || 60));
  const offset = Math.max(0, Number(sp.get('offset') ?? 0) || 0);
  let q = createServiceClient().from('generations').select('*', { count: 'exact' }).eq('user_id', userId).is('deleted_at', null);
  const kind = sp.get('kind');
  if (kind) q = q.in('tool', toolsOfKind(kind));
  const tool = sp.get('tool'); if (tool) q = q.eq('tool', tool);
  const prefix = sp.get('toolPrefix'); if (prefix) q = q.like('tool', `${prefix.replace(/[%_]/g, '')}%`);
  const status = sp.get('status'); if (status && ['queued', 'running', 'succeeded', 'failed', 'canceled'].includes(status)) q = q.eq('status', status as 'queued');
  const model = sp.get('model'); if (model) q = q.eq('model_slug', model);
  if (sp.get('favorite') === '1') q = q.eq('favorite', true);
  const projectId = sp.get('projectId'); if (projectId) q = q.eq('project_id', projectId);
  const text = sp.get('q')?.trim(); if (text) q = q.ilike('prompt', `%${text.replace(/[%_]/g, '').slice(0, 100)}%`);
  const from = sp.get('from'); if (from && !Number.isNaN(Date.parse(from))) q = q.gte('created_at', from);
  const to = sp.get('to'); if (to && !Number.isNaN(Date.parse(to))) q = q.lte('created_at', to.length === 10 ? `${to}T23:59:59.999Z` : to);
  const { data, count, error } = await q.order('created_at', { ascending: false }).range(offset, offset + limit - 1);
  if (error) throw error;
  return { items: await toGenerations(data ?? []), total: count ?? 0 };
}

export async function getOwnGeneration(userId: string, id: string) {
  const { data } = await createServiceClient().from('generations').select('*').eq('id', id).eq('user_id', userId).is('deleted_at', null).maybeSingle();
  return data;
}
