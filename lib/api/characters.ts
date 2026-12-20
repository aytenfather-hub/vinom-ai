'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, qs } from './client';
import { qk } from './hooks';
import type { Character, CharacterImage, GenerationStatus } from '@/lib/types';
import type { Quote } from '@/config/pricing';

/** Characters API hooks (owner-scoped on the server). Other studios can use `useCharacters()` for @mentions. */

export interface TrainingInfo {
  id: string;
  status: GenerationStatus;
  progress: number;
  cost: number;
  refunded: boolean;
  etaSec: number | null;
  error: string | null;
  createdAt: string;
  finishedAt: string | null;
}
export interface CharacterDetail { character: Character; images: CharacterImage[]; training: TrainingInfo | null }

export const ck = {
  list: ['characters'] as const,
  one: (id: string) => ['characters', id] as const,
};

export function useCharacters() {
  return useQuery({
    queryKey: ck.list,
    queryFn: () => api<{ items: Character[] }>('/api/characters').then((r) => r.items),
    refetchInterval: (q) => ((q.state.data ?? []).some((c) => c.status === 'training') ? 1500 : false),
  });
}

export function useCharacter(id: string) {
  return useQuery({
    queryKey: ck.one(id),
    queryFn: () => api<CharacterDetail>(`/api/characters/${id}`),
    refetchInterval: (q) => (q.state.data?.character.status === 'training' ? 1000 : false),
    retry: false,
  });
}

export function useHandleCheck(handle: string, except?: string) {
  const h = handle.trim().toLowerCase().replace(/^@/, '');
  return useQuery({
    queryKey: ['characters', 'check', h, except ?? ''],
    queryFn: () => api<{ handle: string; available: boolean; reason?: 'invalid' | 'taken' | 'reserved' }>(`/api/characters/check${qs({ handle: h, except })}`),
    enabled: h.length > 0,
    staleTime: 5_000,
  });
}

/** Authoritative server quote (POST /api/credits/quote). The browser never sends a cost. */
export function useServerQuote(tool: string, params: Record<string, unknown>, enabled = true) {
  return useQuery({
    queryKey: ['quote', tool, params],
    queryFn: () => api<Quote>('/api/credits/quote', { body: { tool, params } }),
    enabled,
    staleTime: 30_000,
  });
}

export function useCharacterMutations() {
  const qc = useQueryClient();
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ck.list, exact: true });
    qc.invalidateQueries({ queryKey: qk.me });
    qc.invalidateQueries({ queryKey: ['ledger'] });
  };
  return {
    create: useMutation({
      mutationFn: (b: { name: string; handle: string; description: string; consent: boolean } & ({ images: string[] } | { assetIds: string[] })) =>
        api<{ character: Character; training: TrainingInfo | null }>('/api/characters', { body: b }),
      onSettled: refresh,
    }),
    update: useMutation({
      mutationFn: ({ id, ...b }: { id: string; name?: string; handle?: string; description?: string }) =>
        api<{ character: Character }>(`/api/characters/${id}`, { method: 'PATCH', body: b }),
      onSuccess: (r, v) => {
        qc.setQueryData<CharacterDetail>(ck.one(v.id), (old) => (old ? { ...old, character: r.character } : old));
        refresh();
      },
    }),
    remove: useMutation({
      mutationFn: (id: string) => api(`/api/characters/${id}`, { method: 'DELETE' }),
      // keep the detail cache until the page navigates away (removing it would make the mounted observer refetch → 404)
      onSuccess: (_r, id) => { qc.cancelQueries({ queryKey: ck.one(id) }); refresh(); },
    }),
    retrain: useMutation({
      mutationFn: (id: string) => api<{ character: Character; training: TrainingInfo | null }>(`/api/characters/${id}/train`, { method: 'POST', body: {} }),
      onSuccess: (_r, id) => { qc.invalidateQueries({ queryKey: ck.one(id) }); refresh(); },
    }),
  };
}
