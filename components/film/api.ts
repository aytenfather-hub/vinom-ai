'use client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale } from 'next-intl';
import { api } from '@/lib/api/client';
import type { Character } from '@/lib/types';
import type { FilmData, FilmExport, FilmProject } from './types';

export const fk = {
  list: ['film', 'projects'] as const,
  one: (id: string) => ['film', 'project', id] as const,
};

export function useFilms() {
  const locale = useLocale();
  return useQuery({ queryKey: fk.list, queryFn: () => api<{ items: FilmProject[] }>(`/api/film/projects?locale=${locale}`).then((r) => r.items) });
}

/** One film; polls while the export is rendering. */
export function useFilm(id: string) {
  const locale = useLocale();
  return useQuery({
    queryKey: fk.one(id),
    queryFn: () => api<{ project: FilmProject }>(`/api/film/projects/${id}?locale=${locale}`).then((r) => r.project),
    refetchInterval: (q) => (q.state.data?.data.export?.status === 'rendering' ? 800 : false),
    refetchOnWindowFocus: false,
  });
}

export function useCreateFilm() {
  const qc = useQueryClient();
  const locale = useLocale();
  return useMutation({
    mutationFn: (b: { name?: string; starter?: boolean; storyboard?: { idea: string; length: number; style: string; aspect: string; characterId?: string | null } }) => api<{ project: FilmProject }>('/api/film/projects', { body: { ...b, locale } }).then((r) => r.project),
    onSuccess: (p) => { qc.setQueryData(fk.one(p.id), p); qc.invalidateQueries({ queryKey: fk.list }); qc.invalidateQueries({ queryKey: ['projects'] }); },
  });
}

export function useDeleteFilm() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api(`/api/film/projects/${id}`, { method: 'DELETE' }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: fk.list }); qc.invalidateQueries({ queryKey: ['projects'] }); },
  });
}

export function useSaveFilm(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (b: { name?: string; scenes?: FilmData['scenes']; settings?: FilmData['settings'] }) => api<{ project: FilmProject }>(`/api/film/projects/${id}`, { method: 'PATCH', body: b }).then((r) => r.project),
    onSuccess: () => qc.invalidateQueries({ queryKey: fk.list }),
  });
}

export function useFilmExport(id: string) {
  const qc = useQueryClient();
  return {
    start: useMutation({
      mutationFn: () => api<{ export: FilmExport; project: FilmProject }>(`/api/film/projects/${id}/export`, { method: 'POST' }),
      onSuccess: (r) => qc.setQueryData<FilmProject>(fk.one(id), (old) => (old ? { ...old, data: { ...old.data, export: r.export } } : r.project)),
    }),
    clear: useMutation({
      mutationFn: () => api<{ project: FilmProject }>(`/api/film/projects/${id}/export`, { method: 'DELETE' }),
      onSuccess: () => qc.setQueryData<FilmProject>(fk.one(id), (old) => (old ? { ...old, data: { ...old.data, export: null } } : old)),
    }),
  };
}

/** Consistent characters (owned by the Characters area). Tolerates a missing route or an empty list. */
export function useFilmCharacters() {
  return useQuery({
    queryKey: ['characters', 'film-picker'],
    queryFn: async () => {
      try {
        const r = await api<{ items?: Character[]; characters?: Character[] } | Character[]>('/api/characters');
        const list = Array.isArray(r) ? r : r.items ?? r.characters ?? [];
        return list.filter((c) => !c.status || c.status === 'ready');
      } catch {
        return [] as Character[];
      }
    },
    staleTime: 60_000,
    retry: false,
  });
}
