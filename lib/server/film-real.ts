import 'server-only';
import { createServiceClient } from '@/lib/supabase/admin';
import type { User } from '@/lib/types';
import type { FilmData, FilmProject } from '@/components/film/types';
import { deleteProjectReal, projectRoleReal } from './gen/projects-real';
import { liveOrAdmin } from './gen/characters-gate';
import type { filmCreateSchema, filmPatchSchema } from './film';
import { ideaName, initialFilm } from './film';
import { aiStoryboard } from './film-script';
import type { z } from 'zod';
import type { Json } from '@/lib/supabase/types';

/**
 * Film Studio on Supabase: a film is a row of `projects` (kind 'film') with its storyboard in `data`. The same
 * ownership rule as every project (owner, or an accepted member; viewers cannot save), checked here on the service
 * client. Nothing here costs credits: shots are paid one by one through the generation engine.
 */
const db = () => createServiceClient();
const MAX_FILMS = 50;
type Row = { id: string; user_id: string; name: string; data: unknown; created_at: string; updated_at: string };

const asFilm = (data: unknown): FilmData => {
  const d = (data ?? {}) as Partial<FilmData>;
  return {
    scenes: Array.isArray(d.scenes) ? d.scenes : [], settings: d.settings ?? { model: 'seedance-1-lite', resolution: '720p', aspectRatio: '16:9' }, export: null,
    // film.audio: the film's music and narrator (kept on every save, also while the switch is off)
    ...(d.audio && typeof d.audio === 'object' ? { audio: d.audio } : {}),
  };
};
const toFilm = (r: Row): FilmProject => {
  const data = asFilm(r.data);
  const cover = data.scenes.flatMap((s) => s.shots).find((s) => s.keyframe)?.keyframe ?? undefined;
  return { id: r.id, name: r.name, kind: 'film', coverUrl: cover, createdAt: r.created_at, updatedAt: r.updated_at, data };
};

/** Film Studio is staff-only on the real site until film.live is on (the page is a 404 for customers too). */
export { filmOpenFor } from './film-flags';

export async function listFilmsReal(user: User): Promise<FilmProject[]> {
  const { data } = await db().from('projects').select('id, user_id, name, data, created_at, updated_at').eq('user_id', user.id).eq('kind', 'film').order('updated_at', { ascending: false }).limit(MAX_FILMS);
  return (data ?? []).map((r) => toFilm(r as Row));
}

export async function createFilmReal(user: User, b: z.infer<typeof filmCreateSchema>, locale: 'ar' | 'en') {
  const sb = db();
  const { count } = await sb.from('projects').select('id', { count: 'exact', head: true }).eq('user_id', user.id).eq('kind', 'film');
  if ((count ?? 0) >= MAX_FILMS) return { ok: false as const, status: 400, code: 'too_many_projects' };
  // three minutes is the screenwriter v2's (film.script_v2: admins always, customers once it is on)
  if (b.storyboard?.length === 180 && !(await liveOrAdmin('film.script_v2', user))) return { ok: false as const, status: 400, code: 'length_locked' };
  const n = (count ?? 0) + 1;
  // film.ai_script: the screenwriter's shots (each a different place, action, moment); else the free template
  const ai = b.storyboard ? await aiStoryboard(user, b.storyboard, locale) : null;
  // the title: the person's own name, else the writer's short title, else a short complete phrase from the idea (never cut mid-sentence)
  const name = b.name || ai?.title || (b.storyboard ? ideaName(b.storyboard.idea) : '') || (locale === 'ar' ? `فيلم ${n}` : `Untitled film ${n}`);
  let data: FilmData;
  if (ai) { const { title: _t, ...rest } = ai; void _t; data = rest; } else data = initialFilm(b, locale);
  // the sample film's keyframes are demo pictures: a real film starts without them
  for (const sc of data.scenes) for (const s of sc.shots) if (!b.storyboard) s.keyframe = null;
  const { data: row, error } = await sb.from('projects').insert({ user_id: user.id, name, description: '', kind: 'film', data: data as unknown as Json }).select('id, user_id, name, data, created_at, updated_at').single();
  if (error) throw error;
  return { ok: true as const, project: toFilm(row as Row) };
}

export async function getFilmReal(user: User, id: string): Promise<FilmProject | null> {
  const r = await projectRoleReal(user.id, id);
  if (!r || r.row.kind !== 'film') return null;
  return toFilm(r.row as Row);
}

export async function patchFilmReal(user: User, id: string, b: z.infer<typeof filmPatchSchema>) {
  const r = await projectRoleReal(user.id, id);
  if (!r || r.row.kind !== 'film') return { ok: false as const, status: 404, code: 'not_found' };
  if (r.role === 'viewer') return { ok: false as const, status: 403, code: 'forbidden' };
  const d = asFilm(r.row.data);
  if (b.scenes) d.scenes = b.scenes;
  if (b.settings) d.settings = b.settings;
  if (b.audio !== undefined) d.audio = b.audio;
  const patch: { updated_at: string; data: Json; name?: string } = { updated_at: new Date().toISOString(), data: d as unknown as Json };
  if (b.name) patch.name = b.name;
  const { data: row, error } = await db().from('projects').update(patch).eq('id', id).select('id, user_id, name, data, created_at, updated_at').single();
  if (error) throw error;
  return { ok: true as const, project: toFilm(row as Row) };
}

export async function deleteFilmReal(user: User, id: string) {
  const r = await projectRoleReal(user.id, id);
  if (!r || r.row.kind !== 'film') return { ok: false as const, status: 404, code: 'not_found' };
  return deleteProjectReal(user, id);
}
