'use client';
import * as React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

const KNOWN_CODES = new Set(['coming_soon', 'generation_paused', 'capacity_reached', 'provider_unavailable', 'model_unavailable', 'rate_limited', 'image_required', 'prompt_required', 'invalid_params', 'audio_unavailable']);
import { useTranslations } from 'next-intl';
import { api, ApiClientError } from '@/lib/api/client';
import { qk, useCostPreview, useCreateGeneration, useMe, type CreateGenerationInput } from '@/lib/api/hooks';
import { useUi } from '@/lib/stores/ui';
import type { Generation } from '@/lib/types';
import type { GenerateState } from './generate-button';

/**
 * One hook per studio: live cost preview + submit + tracking the job it started.
 *   const g = useStudioGenerate({ tool: 'image.create', params, prompt, requirePrompt: true });
 *   <GenerateButton {...g.buttonProps} />
 * The cost shown is a preview; the server recomputes and NEVER accepts a cost from here.
 */
export function useStudioGenerate({
  tool, params, prompt = '', negativePrompt, inputs, requirePrompt = true, requireInputs = 0, projectId, onCreated, extraValid = true,
}: {
  tool: string;
  params: Record<string, unknown>;
  prompt?: string;
  negativePrompt?: string;
  inputs?: CreateGenerationInput['inputs'];
  requirePrompt?: boolean;
  requireInputs?: number;
  projectId?: string;
  onCreated?: (g: Generation) => void;
  extraValid?: boolean;
}) {
  const t = useTranslations('studio');
  const { data: me } = useMe();
  const { quote, error } = useCostPreview(tool, params);
  const create = useCreateGeneration();
  const openModal = useUi((s) => s.openModal);
  const qc = useQueryClient();
  const [trackId, setTrackId] = React.useState<string | null>(null);

  const tracked = useQuery({
    queryKey: qk.generation(trackId ?? 'none'),
    enabled: !!trackId,
    queryFn: () => api<{ generation: Generation }>(`/api/generations/${trackId}`).then((r) => r.generation),
    refetchInterval: (q) => (q.state.data && !['queued', 'running'].includes(q.state.data.status) ? false : 1000),
  });
  React.useEffect(() => {
    const g = tracked.data;
    if (!g) return;
    if (g.status === 'succeeded') { toast.success(t('toast.done')); setTrackId(null); }
    if (g.status === 'failed') { toast.error(t('toast.failed', { n: g.cost })); setTrackId(null); qc.invalidateQueries({ queryKey: ['catalog'] }); }
    // balance changed (capture or refund) → refresh header credits + ledger
    if (!['queued', 'running'].includes(g.status)) { qc.invalidateQueries({ queryKey: qk.me }); qc.invalidateQueries({ queryKey: ['ledger'] }); }
  }, [tracked.data, t, qc]);

  const valid = extraValid && (!requirePrompt || prompt.trim().length > 0) && (inputs?.length ?? 0) >= requireInputs;
  let state: GenerateState = 'ready';
  if (!me) state = 'signin';
  else if (error?.code === 'resolution_locked') state = 'locked';
  else if (error || !quote) state = 'invalid';
  else if (me.wallet.balance < quote.total) state = 'insufficient';
  else if (create.isPending) state = 'submitting';
  else if (!valid) state = 'invalid';

  const generate = React.useCallback(async () => {
    try {
      const gen = await create.mutateAsync({ tool, prompt, negativePrompt, params, inputs, projectId });
      setTrackId(gen.id);
      onCreated?.(gen);
      return gen;
    } catch (e) {
      if (e instanceof ApiClientError) {
        if (e.code === 'insufficient_credits' || e.code === 'resolution_locked' || e.code === 'concurrency_limit') {
          if (e.code === 'concurrency_limit') toast.warning(t('toast.concurrency'));
        } else if (e.code === 'prompt_blocked') toast.error(t('toast.blocked'));
        else if (KNOWN_CODES.has(e.code)) {
          toast.error(t(`toast.codes.${e.code}`));
          if (e.code === 'audio_unavailable') qc.invalidateQueries({ queryKey: ['catalog'] }); // show the paused notice
        }
        else toast.error(e.message);
      } else toast.error(t('toast.error'));
      return null;
    }
  }, [create, tool, prompt, negativePrompt, params, inputs, projectId, onCreated, t, qc]);

  const active = tracked.data && ['queued', 'running'].includes(tracked.data.status) ? tracked.data : null;
  return {
    quote,
    pricingError: error,
    state,
    generate,
    active,
    buttonProps: {
      quote,
      state,
      onGenerate: generate,
      onGetCredits: () => openModal('topup', { needed: quote?.total, balance: me?.wallet.balance }),
      onUpgrade: () => openModal('upgrade', { reason: 'resolution_locked' }),
      progress: active ? active.progress : null,
      etaSec: active?.etaSec ?? null,
      disabledReason: !valid ? (requirePrompt && !prompt.trim() ? t('needPrompt') : t('needInput')) : undefined,
    },
  };
}
