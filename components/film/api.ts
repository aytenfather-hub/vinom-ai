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
    mutationFn: (b: { name?: string; scenes?: FilmData['scenes']; settings?: FilmData['settings']; audio?: FilmData['audio'] }) => api<{ project: FilmProject }>(`/api/film/projects/${id}`, { method: 'PATCH', body: b }).then((r) => r.project),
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

/** film.edit: «اجمع الفيلم» on the server (free). Polls while the film is being joined. */
export interface FilmRender {
  id: string; status: 'queued' | 'composing' | 'done' | 'failed'; stage: string | null; progress: number;
  error: string | null; detail: string | null; durationSec: number | null; width: number | null; height: number | null;
  assetId: string | null; url: string | null; createdAt: string; finishedAt: string | null; checks: { notes?: string[]; music?: boolean; lines?: number; subtitles?: boolean; loudness?: number | null; sfx?: number } | null;
}
/** film.audio: what of the film's sound goes in (null when the switch is off for this account or there is no sound) */
export interface FilmRenderAudio { music: 'none' | 'pending' | 'ready' | 'failed' | 'missing'; lines: number; unmade: string[]; pending: string[]; subtitles: boolean; sfx?: number; sfxUnmade?: string[] }
export interface FilmRenderState { render: FilmRender | null; ready: { missing: string[]; seconds: number; shots: number; limit: number; audio?: FilmRenderAudio | null } }
export interface FilmRenderOptions { title: boolean; titleText?: string; end: boolean; endText?: string; fades: boolean; locale: 'ar' | 'en' }

export function useFilmRender(id: string, enabled: boolean) {
  const qc = useQueryClient();
  const key = ['film', 'render', id] as const;
  const state = useQuery({
    queryKey: key,
    enabled,
    queryFn: () => api<FilmRenderState>(`/api/film/projects/${id}/render`),
    refetchInterval: (q) => { const s = q.state.data?.render?.status; return s === 'queued' || s === 'composing' ? 2500 : false; },
  });
  const start = useMutation({
    mutationFn: (o: FilmRenderOptions) => api<{ render: FilmRender }>(`/api/film/projects/${id}/render`, { method: 'POST', body: o }),
    onSuccess: (r) => qc.setQueryData<FilmRenderState>(key, (old) => (old ? { ...old, render: r.render } : old)),
  });
  return { state, start };
}
