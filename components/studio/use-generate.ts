'use client';
import * as React from 'react';
import { useQueries, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { announceGenerationSucceeded } from '@/components/reviews/review-prompt';

const KNOWN_CODES = new Set(['model_maintenance', 'coming_soon', 'generation_paused', 'capacity_reached', 'provider_unavailable', 'model_unavailable', 'rate_limited', 'image_required', 'prompt_required', 'invalid_params', 'audio_unavailable']);
import { useTranslations } from 'next-intl';
import { api, ApiClientError } from '@/lib/api/client';
import { qk, useCostPreview, useCreateGeneration, useMe, type CreateGenerationInput } from '@/lib/api/hooks';
import { useUi } from '@/lib/stores/ui';
import { modelMaintenance, useCatalog, useFeature } from '@/lib/api/catalog';
import { EDIT_TOOL_MODEL } from '@/lib/catalog/models';
import { patchGeneration } from '@/lib/api/generation-cache';
import type { Generation } from '@/lib/types';
import type { GenerateState } from './generate-button';
import { useAppealAction } from '@/components/feedback/appeal-action';

/**
 * One hook per studio: live cost preview + submit + tracking the job it started.
 *   const g = useStudioGenerate({ tool: 'image.create', params, prompt, requirePrompt: true });
 *   <GenerateButton {...g.buttonProps} />
 * The cost shown is a preview; the server recomputes and NEVER accepts a cost from here.
 */
export function useStudioGenerate({
  tool, params, prompt = '', negativePrompt, inputs, requirePrompt = true, requireInputs = 0, projectId, onCreated, extraValid = true, pricedAs,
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
  /** price preview as another tool (mini-apps are priced as the model they run; the server does the same) */
  pricedAs?: { tool: string; params: Record<string, unknown> } | null;
}) {
  const t = useTranslations('studio');
  const appeal = useAppealAction();
  const { data: me } = useMe();
  const { quote, error } = useCostPreview(pricedAs?.tool ?? tool, pricedAs?.params ?? params);
  const create = useCreateGeneration();
  const openModal = useUi((s) => s.openModal);
  const qc = useQueryClient();
  // every job started here is tracked until it finishes: several can run at once, up to the plan's concurrency
  const [trackIds, setTrackIds] = React.useState<string[]>([]);
  const tracked = useQueries({
    queries: trackIds.map((id) => ({
      queryKey: qk.generation(id),
      queryFn: () => api<{ generation: Generation }>(`/api/generations/${id}`).then((r) => r.generation),
      refetchInterval: (q: { state: { data?: Generation } }) => (q.state.data && !['queued', 'running'].includes(q.state.data.status) ? false : 1000),
    })),
  });
  // every new state of a tracked job (progress, status, outputs) is patched into the cached lists that show it
  const stateKey = tracked.map((q) => `${q.data?.id}:${q.data?.status}:${q.data?.progress}:${q.data?.outputs?.length ?? 0}`).join('|');
  React.useEffect(() => {
    for (const q of tracked) if (q.data) patchGeneration(qc, q.data);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stateKey]);
  const finishedKey = tracked.map((q) => `${q.data?.id}:${q.data?.status}`).join('|');
  React.useEffect(() => {
    const done: string[] = [];
    for (const q of tracked) {
      const g = q.data;
      if (!g || ['queued', 'running'].includes(g.status)) continue;
      done.push(g.id);
      if (g.status === 'succeeded') { toast.success(t('toast.done')); announceGenerationSucceeded(g.id); }
      if (g.status === 'failed') { toast.error(t('toast.failed', { n: g.cost })); qc.invalidateQueries({ queryKey: ['catalog'] }); }
    }
    if (!done.length) return;
    setTrackIds((ids) => ids.filter((id) => !done.includes(id)));
    // balance changed (capture or refund) → refresh header credits + ledger
    qc.invalidateQueries({ queryKey: qk.me });
    qc.invalidateQueries({ queryKey: ['ledger'] });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finishedKey]);
  const running = tracked.map((q) => q.data).filter((g): g is Generation => !!g && ['queued', 'running'].includes(g.status));
  const concurrency = me?.plan?.concurrency ?? 1;
  const atLimit = trackIds.length >= concurrency;
  // say the plan's parallel limit under the button and on press, instead of a silent disabled button (flag studio.busy_note)
  const busyNoteOn = useFeature('studio.busy_note');

  const valid = extraValid && (!requirePrompt || prompt.trim().length > 0) && (inputs?.length ?? 0) >= requireInputs;
  let state: GenerateState = 'ready';
  if (!me) state = 'signin';
  else if (error?.code === 'resolution_locked') state = 'locked';
  else if (error || !quote) state = 'invalid';
  else if (me.wallet.balance < quote.total) state = 'insufficient';
  else if (create.isPending) state = 'submitting';
  else if (!valid) state = 'invalid';
  else if (atLimit) state = 'busy';
  // the model's provider is paused by the owner: say so on the button, never send (the server refuses it too)
  const catalog = useCatalog();
  const modelSlug = String(pricedAs?.params.model ?? params.model ?? (tool === 'edit.image' || tool === 'edit.video' ? EDIT_TOOL_MODEL[String(params.tool)] ?? '' : ''));
  if (state !== 'signin' && modelMaintenance(catalog.data, modelSlug)) state = 'maintenance';

  const generate = React.useCallback(async () => {
    try {
      const gen = await create.mutateAsync({ tool, prompt, negativePrompt, params, inputs, projectId });
      setTrackIds((ids) => (ids.includes(gen.id) ? ids : [...ids, gen.id]));
      onCreated?.(gen);
      return gen;
    } catch (e) {
      if (e instanceof ApiClientError) {
        if (e.code === 'insufficient_credits' || e.code === 'resolution_locked' || e.code === 'concurrency_limit') {
          if (e.code === 'concurrency_limit') toast.warning(t('toast.concurrency'));
        } else if (e.code === 'prompt_blocked') {
          // the server says why (category); a known reason gets its own sentence, anything else the general line
          const reason = typeof e.data?.reason === 'string' ? e.data.reason : '';
          toast.error(t('toast.blocked'), { description: reason && t.has(`toast.blockedReason.${reason}`) ? t(`toast.blockedReason.${reason}`) : undefined, action: appeal(e, 'prompt') });
        }
        else if (KNOWN_CODES.has(e.code)) {
          toast.error(t(`toast.codes.${e.code}`));
          if (e.code === 'audio_unavailable' || e.code === 'model_maintenance') qc.invalidateQueries({ queryKey: ['catalog'] }); // show the paused notice
        }
        else toast.error(e.message);
      } else toast.error(t('toast.error'));
      return null;
    }
  }, [create, tool, prompt, negativePrompt, params, inputs, projectId, onCreated, t, qc, appeal]);

  // the button shows the most recent running job
  const active = running.length ? running[running.length - 1] : null;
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
      disabledReason: !valid ? (requirePrompt && !prompt.trim() ? t('needPrompt') : t('needInput')) : atLimit ? t('toast.concurrency') : undefined,
      running: running.length,
      busyNote: busyNoteOn && atLimit ? t('busyNote', { n: trackIds.length, limit: concurrency }) : undefined,
      onBusy: () => toast.info(t('busyNote', { n: trackIds.length, limit: concurrency })),
    },
  };
}
