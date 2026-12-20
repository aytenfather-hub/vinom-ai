'use client';
import * as React from 'react';
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, ApiClientError } from '@/lib/api/client';
import { qk } from '@/lib/api/hooks';
import { useUi } from '@/lib/stores/ui';
import type { Generation, L10n } from '@/lib/types';

/** Client mirror of lib/server/agent.ts shapes (server is the source of truth, incl. every cost). */
export type Group = 'format' | 'duration' | 'style';
export type Language = 'ar' | 'en' | 'none';
export interface AgentShot {
  id: string; n: number; title: L10n; description: L10n; prompt: string; model: string; duration: number; aspectRatio: string; sound: boolean; resolution?: string; cost: number; generationId?: string;
}
export interface AgentMessage {
  id: string; role: 'user' | 'director'; at: string; text?: string; choice?: { group: Group; value: string };
  key?: string; vars?: Record<string, string | number>; chips?: { group: Group; options: string[] }; card?: 'plan' | 'run';
  /** smart director: its own words (key 'say') or a line before the question; tap-to-send next messages */
  say?: string; suggestions?: string[];
}
export interface Conversation {
  id: string; title: string; stage: 'chat' | 'format' | 'duration' | 'style' | 'plan'; idea: string;
  brief: { format?: string; duration?: number; style?: string; language: Language };
  messages: AgentMessage[]; shots: AgentShot[]; totalCost: number; createdAt: string; updatedAt: string; demo?: boolean;
}
export interface ConversationSummary { id: string; title: string; stage: Conversation['stage']; shotCount: number; totalCost: number; updatedAt: string; demo?: boolean }

export const ak = { list: ['agent'] as const, one: (id: string) => ['agent', id] as const };

export function useConversations() {
  return useQuery({ queryKey: ak.list, queryFn: () => api<{ items: ConversationSummary[] }>('/api/agent').then((r) => r.items) });
}

export interface Greeting { name?: string; brand?: string; last?: { id: string; title: string }; ideas: string[] }
/** The smart director's opening (null when it is off or in demo). */
export function useGreeting(lang: string) {
  return useQuery({
    queryKey: ['agent', 'greeting', lang],
    queryFn: () => api<{ greeting: Greeting | null }>(`/api/agent/greeting?lang=${lang === 'en' ? 'en' : 'ar'}`).then((r) => r.greeting),
    staleTime: 5 * 60_000,
    retry: false,
  });
}

export function useConversation(id: string | null) {
  return useQuery({
    queryKey: ak.one(id ?? 'none'),
    enabled: !!id,
    queryFn: () => api<{ conversation: Conversation }>(`/api/agent/${id}`).then((r) => r.conversation),
    retry: false,
  });
}

export function useAgentMutations() {
  const qc = useQueryClient();
  const put = (c: Conversation) => {
    qc.setQueryData(ak.one(c.id), c);
    qc.invalidateQueries({ queryKey: ak.list, exact: true });
  };
  return {
    send: useMutation({
      mutationFn: (b: { conversationId?: string; text?: string; choice?: { group: Group; value: string }; hour?: number }) => api<{ conversation: Conversation }>('/api/agent', { body: b }).then((r) => r.conversation),
      onSuccess: put,
    }),
    patch: useMutation({
      mutationFn: ({ id, ...b }: { id: string; language?: Language; shots?: { id: string; prompt: string; model: string; duration: number }[]; runs?: Record<string, string> }) =>
        api<{ conversation: Conversation }>(`/api/agent/${id}`, { method: 'PATCH', body: b }).then((r) => r.conversation),
      onSuccess: put,
    }),
    remove: useMutation({
      mutationFn: (id: string) => api(`/api/agent/${id}`, { method: 'DELETE' }),
      onSuccess: (_r, id) => { qc.removeQueries({ queryKey: ak.one(id) }); qc.invalidateQueries({ queryKey: ak.list, exact: true }); },
    }),
  };
}

/** Live status of the generations started for shots (polls every second while any is active). */
export function useShotGenerations(ids: string[]) {
  return useQueries({
    queries: ids.map((id) => ({
      queryKey: qk.generation(id),
      queryFn: () => api<{ generation: Generation }>(`/api/generations/${id}`).then((r) => r.generation),
      refetchInterval: (q: { state: { data?: Generation } }) => (q.state.data && !['queued', 'running'].includes(q.state.data.status) ? false : 1000),
    })),
  });
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * "Run all": posts every shot to POST /api/generations (server prices each one — no cost is sent),
 * respecting the plan's parallel limit (waits and retries on 429), and records generation ids on the conversation.
 */
export function useRunAll(onError: (code: string) => void) {
  const qc = useQueryClient();
  const openModal = useUi((s) => s.openModal);
  const { patch } = useAgentMutations();
  const [running, setRunning] = React.useState(false);
  const [submitted, setSubmitted] = React.useState(0);
  const cancelRef = React.useRef(false);

  React.useEffect(() => () => { cancelRef.current = true; }, []);

  const run = React.useCallback(async (c: Conversation, shots: AgentShot[]) => {
    setRunning(true);
    setSubmitted(0);
    cancelRef.current = false;
    try {
      for (const s of shots) {
        let gen: Generation | null = null;
        for (let attempt = 0; attempt < 120 && !gen && !cancelRef.current; attempt++) {
          try {
            gen = await api<{ generation: Generation }>('/api/generations', {
              body: { tool: 'video.create', prompt: s.prompt, params: { model: s.model, duration: s.duration, resolution: s.resolution ?? '720p', aspectRatio: s.aspectRatio, sound: s.sound } },
            }).then((r) => r.generation);
          } catch (e) {
            if (e instanceof ApiClientError && e.code === 'concurrency_limit') { await sleep(1500); continue; }
            if (e instanceof ApiClientError && e.code === 'insufficient_credits') openModal('topup', { needed: e.data?.needed, balance: e.data?.balance });
            onError(e instanceof ApiClientError ? e.code : 'error');
            return;
          }
        }
        if (!gen) return;
        qc.setQueryData(qk.generation(gen.id), gen);
        await patch.mutateAsync({ id: c.id, runs: { [s.id]: gen.id } });
        setSubmitted((n) => n + 1);
        qc.invalidateQueries({ queryKey: qk.me });
      }
    } finally {
      setRunning(false);
      qc.invalidateQueries({ queryKey: ['generations'] });
      qc.invalidateQueries({ queryKey: ['ledger'] });
    }
  }, [openModal, onError, patch, qc]);

  return { run, running, submitted };
}
