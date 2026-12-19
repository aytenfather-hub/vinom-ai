import 'server-only';
import { createServiceClient } from '@/lib/supabase/admin';
import type { User } from '@/lib/types';
import { toGenerations } from './engine';
import { publicGeneration } from '@/lib/server/jobs';

/**
 * Projects on Supabase. Every read and write checks the caller's role here (service client), the same rule the
 * table's RLS states: owner, or an accepted member (edit / view). Others get 404, never a hint that it exists.
 */
type Kind = 'general' | 'marketing' | 'film';
export type ProjectRole = 'owner' | 'editor' | 'viewer';
type Row = { id: string; user_id: string; name: string; kind: Kind; description: string | null; cover_path: string | null; data: unknown; created_at: string; updated_at: string };

const db = () => createServiceClient();
const roleOf = (r: string): ProjectRole => (r === 'owner' ? 'owner' : r === 'edit' ? 'editor' : 'viewer');
export const projectHref = (p: { id: string; kind: Kind }) => (p.kind === 'marketing' ? `/app/marketing/projects/${p.id}` : p.kind === 'film' ? `/app/film/${p.id}` : `/app/projects/${p.id}`);
const MAX_PROJECTS = 200;

async function rolesFor(userId: string): Promise<Map<string, ProjectRole>> {
  const sb = db();
  const [own, mem] = await Promise.all([
    sb.from('projects').select('id').eq('user_id', userId),
    sb.from('project_members').select('project_id, role').eq('user_id', userId).eq('accepted', true),
  ]);
  const m = new Map<string, ProjectRole>();
  for (const r of mem.data ?? []) m.set(r.project_id, roleOf(String(r.role)));
  for (const r of own.data ?? []) m.set(r.id, 'owner');
  return m;
}

export async function projectRoleReal(userId: string, projectId: string): Promise<{ row: Row; role: ProjectRole } | null> {
  if (!/^[0-9a-f-]{36}$/i.test(projectId)) return null;
  const sb = db();
  const { data: row } = await sb.from('projects').select('*').eq('id', projectId).maybeSingle();
  if (!row) return null;
  if (row.user_id === userId) return { row: row as Row, role: 'owner' };
  const { data: m } = await sb.from('project_members').select('role, accepted').eq('project_id', projectId).eq('user_id', userId).maybeSingle();
  return m?.accepted ? { row: row as Row, role: roleOf(String(m.role)) } : null;
}

async function summaries(rows: Row[], roles: Map<string, ProjectRole>, user: User) {
  if (!rows.length) return [];
  const sb = db();
  const ids = rows.map((r) => r.id);
  const [{ data: gens }, { data: members }] = await Promise.all([
    sb.from('generations').select('*').in('project_id', ids).is('deleted_at', null).eq('status', 'succeeded').order('created_at', { ascending: false }).limit(400),
    sb.from('project_members').select('project_id, user_id, email, role, accepted').in('project_id', ids),
  ]);
  const byProject = new Map<string, NonNullable<typeof gens>>();
  for (const g of gens ?? []) { const l = byProject.get(g.project_id!) ?? []; l.push(g); byProject.set(g.project_id!, l); }
  // thumbnails: the first four visual outputs of each project, signed once
  const firsts = [...byProject.values()].flatMap((l) => l.slice(0, 4));
  const signed = new Map((await toGenerations(firsts)).map((g) => [g.id, g]));
  return rows.map((p) => {
    const list = byProject.get(p.id) ?? [];
    const thumbs = list.slice(0, 4).flatMap((g) => (signed.get(g.id)?.outputs ?? []).filter((o) => o.kind !== 'audio').map((o) => o.thumbUrl ?? o.url)).slice(0, 4);
    const mem = (members ?? []).filter((m) => m.project_id === p.id);
    return {
      id: p.id, name: p.name, kind: p.kind, description: p.description ?? '', coverUrl: thumbs[0], createdAt: p.created_at, updatedAt: p.updated_at,
      role: roles.get(p.id) ?? null, href: projectHref(p), thumbs, generationCount: list.length,
      members: [
        { email: p.user_id === user.id ? user.email : '', role: 'owner' as const, status: 'active' as const, userId: p.user_id, displayName: p.user_id === user.id ? (user.email.split('@')[0]) : '', avatarSeed: p.user_id },
        ...mem.filter((m) => m.user_id !== p.user_id).map((m) => ({ email: m.email, role: roleOf(String(m.role)), status: m.accepted ? ('active' as const) : ('invited' as const), userId: m.user_id ?? undefined, displayName: m.email.split('@')[0], avatarSeed: m.email })),
      ],
    };
  });
}

export async function listProjectsReal(user: User, sp: URLSearchParams) {
  const roles = await rolesFor(user.id);
  if (!roles.size) return { items: [] };
  let q = db().from('projects').select('*').in('id', [...roles.keys()]).order('updated_at', { ascending: false }).limit(MAX_PROJECTS);
  const kind = sp.get('kind'); if (kind === 'general' || kind === 'marketing' || kind === 'film') q = q.eq('kind', kind);
  const text = sp.get('q')?.trim(); if (text) q = q.ilike('name', `%${text.replace(/[%_\\]/g, (c) => `\\${c}`).slice(0, 80)}%`);
  const { data } = await q;
  return { items: await summaries((data ?? []) as Row[], roles, user) };
}

export async function createProjectReal(user: User, d: { name: string; description?: string; kind: Kind }) {
  const sb = db();
  const { count } = await sb.from('projects').select('id', { count: 'exact', head: true }).eq('user_id', user.id);
  if ((count ?? 0) >= MAX_PROJECTS) return { ok: false as const, status: 400, code: 'too_many_projects', message: 'Too many projects' };
  const { data, error } = await sb.from('projects').insert({ user_id: user.id, name: d.name, description: d.description ?? '', kind: d.kind }).select('*').single();
  if (error) throw error;
  const [s] = await summaries([data as Row], new Map([[data.id, 'owner']]), user);
  return { ok: true as const, project: s };
}

export async function projectDetailReal(user: User, id: string) {
  const r = await projectRoleReal(user.id, id);
  if (!r) return null;
  const { data: gens } = await db().from('generations').select('*').eq('project_id', id).is('deleted_at', null).order('created_at', { ascending: false }).limit(300);
  const [s] = await summaries([r.row], new Map([[id, r.role]]), user);
  return { project: s, generations: (await toGenerations(gens ?? [])).map(publicGeneration) };
}

export async function patchProjectReal(user: User, id: string, d: { name?: string; description?: string }) {
  const r = await projectRoleReal(user.id, id);
  if (!r) return { ok: false as const, status: 404, code: 'not_found', message: 'Not found' };
  if (r.role === 'viewer') return { ok: false as const, status: 403, code: 'forbidden', message: 'View-only access' };
  const patch: { updated_at: string; name?: string; description?: string } = { updated_at: new Date().toISOString() };
  if (d.name) patch.name = d.name;
  if (d.description !== undefined) patch.description = d.description;
  const { data, error } = await db().from('projects').update(patch).eq('id', id).select('*').single();
  if (error) throw error;
  const [s] = await summaries([data as Row], new Map([[id, r.role]]), user);
  return { ok: true as const, project: s };
}

/** Owner only. The generations stay in their owners' libraries, detached from the project. */
export async function deleteProjectReal(user: User, id: string) {
  const r = await projectRoleReal(user.id, id);
  if (!r) return { ok: false as const, status: 404, code: 'not_found', message: 'Not found' };
  if (r.role !== 'owner') return { ok: false as const, status: 403, code: 'forbidden', message: 'Only the owner can delete a project' };
  const sb = db();
  await sb.from('generations').update({ project_id: null }).eq('project_id', id);
  await sb.from('project_members').delete().eq('project_id', id);
  const { error } = await sb.from('projects').delete().eq('id', id).eq('user_id', user.id);
  if (error) throw error;
  return { ok: true as const };
}

/** Owner/editor; a member files or unfiles only THEIR OWN generations (others' ids are ignored). */
export async function projectItemsReal(user: User, id: string, d: { generationIds: string[]; action: 'add' | 'remove' }) {
  const r = await projectRoleReal(user.id, id);
  if (!r) return { ok: false as const, status: 404, code: 'not_found', message: 'Not found' };
  if (r.role === 'viewer') return { ok: false as const, status: 403, code: 'forbidden', message: 'View-only access' };
  const ids = d.generationIds.filter((x) => /^[0-9a-f-]{36}$/i.test(x));
  if (!ids.length) return { ok: true as const, affected: 0 };
  const sb = db();
  let q = sb.from('generations').update({ project_id: d.action === 'add' ? id : null }).in('id', ids).eq('user_id', user.id).is('deleted_at', null);
  if (d.action === 'remove') q = q.eq('project_id', id);
  const { data, error } = await q.select('id');
  if (error) throw error;
  await sb.from('projects').update({ updated_at: new Date().toISOString() }).eq('id', id);
  return { ok: true as const, affected: data?.length ?? 0 };
}
