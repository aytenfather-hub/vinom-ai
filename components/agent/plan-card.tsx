'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { modelAvailable, modelHidden, useCatalog } from '@/lib/api/catalog';
import { toast } from 'sonner';
import { AlertTriangle, Check, ChevronDown, Clapperboard, Loader2, Pencil, Trash2 } from 'lucide-react';
import { Select, Segmented, Progress } from '@/components/ui/controls';
import { Textarea } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Credits } from '@/components/ui/spark';
import { MediaTile } from '@/components/media/media-tile';
import { GenerateButton, type GenerateState } from '@/components/studio/generate-button';
import { useMe } from '@/lib/api/hooks';
import { useUi } from '@/lib/stores/ui';
import { durationsFor, models } from '@/lib/catalog/models';
import { cn, l10n } from '@/lib/utils';
import type { Generation } from '@/lib/types';
import { useAgentMutations, useRunAll, useShotGenerations, type AgentShot, type Conversation, type Language } from './use-agent';

const VIDEO_MODELS = models.filter((m) => m.kind === 'video' && m.capabilities.includes('text-to-video') && !m.comingSoon);
const DURATIONS = [3, 4, 5, 6, 8, 10, 12, 15];

/** Shot breakdown: edit / remove shots, voiceover language, total (server-quoted) and Run all. */
export function PlanCard({ c, editable }: { c: Conversation; editable: boolean }) {
  const t = useTranslations('agent');
  const locale = useLocale();
  const { data: me } = useMe();
  const openModal = useUi((s) => s.openModal);
  const { patch } = useAgentMutations();
  const { run, running, submitted } = useRunAll((code) => {
    if (code !== 'insufficient_credits') toast.error(code === 'prompt_blocked' ? t('errors.blocked') : t('errors.run'));
  });

  const save = (shots: AgentShot[], extra: { language?: Language } = {}) =>
    patch.mutate(
      { id: c.id, shots: shots.map((s) => ({ id: s.id, prompt: s.prompt, model: s.model, duration: s.duration })), ...extra },
      { onError: () => toast.error(t('errors.save')) },
    );

  const started = c.shots.filter((s) => s.generationId);
  const gens = useShotGenerations(started.map((s) => s.generationId!));
  const failedIds = new Set(started.filter((_, i) => ['failed', 'canceled'].includes(gens[i]?.data?.status ?? '')).map((s) => s.id));
  const pending = c.shots.filter((s) => !s.generationId || failedIds.has(s.id));
  const toRunCost = pending.reduce((a, s) => a + s.cost, 0);
  const balance = me?.wallet.balance ?? 0;
  let state: GenerateState = 'ready';
  if (!me) state = 'signin';
  else if (!pending.length || patch.isPending) state = 'invalid';
  else if (balance < toRunCost) state = 'insufficient';
  else if (running) state = 'submitting';

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-line bg-surface-1 p-3 md:p-4" data-testid="agent-plan">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 t-label text-text">
          <Clapperboard className="size-4" />
          {t('plan.title', { count: c.shots.length })}
        </div>
        <div className="flex flex-wrap items-center gap-2 t-caption text-text-muted">
          <span>{t(`chips.format.${c.brief.format ?? 'wide'}`)}</span>·
          <span>{t(`chips.style.${c.brief.style ?? 'cinematic'}`)}</span>·
          <span className="font-mono" dir="ltr">{c.shots.reduce((a, s) => a + s.duration, 0)}s</span>
        </div>
      </div>

      {editable ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="t-caption text-text-muted">{t('plan.voiceover')}</span>
          <Segmented<Language>
            size="sm"
            ariaLabel={t('plan.voiceover')}
            value={c.brief.language}
            onChange={(v) => save(c.shots, { language: v })}
            options={(['ar', 'en', 'none'] as const).map((v) => ({ value: v, label: t(`plan.lang.${v}`) }))}
          />
        </div>
      ) : null}

      <ol className="flex flex-col gap-2">
        {c.shots.map((s) => (
          <ShotRow
            key={s.id}
            s={s}
            locale={locale}
            editable={editable && (!s.generationId || failedIds.has(s.id)) && !running}
            onChange={(next) => save(c.shots.map((x) => (x.id === s.id ? next : x)))}
            onRemove={() => {
              if (c.shots.length <= 1) return toast.warning(t('plan.keepOne'));
              save(c.shots.filter((x) => x.id !== s.id));
            }}
          />
        ))}
      </ol>

      <div className="flex flex-col gap-3 border-t border-line pt-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-0.5">
          <span className="t-caption text-text-muted">{t('plan.total')}</span>
          <span className="flex items-center gap-2">
            <Credits value={c.totalCost} className="text-[18px] text-ember-ink" />
            {patch.isPending ? <Loader2 className="size-4 animate-spin text-text-muted motion-reduce:animate-none" aria-label={t('plan.repricing')} /> : null}
          </span>
          <span className="t-caption text-text-muted">{t('plan.serverPriced')}</span>
        </div>
        {editable && !pending.length && !running ? (
          <p className="t-caption text-text-muted" data-testid="agent-all-started">{t('plan.allStarted')}</p>
        ) : editable ? (
          <div className="sm:w-64">
            <GenerateButton
              quote={{ tool: 'video.create', total: toRunCost, providerUsd: 0, lines: [{ key: 'outputs', value: `×${pending.length}` }] }}
              state={state}
              label={running ? t('plan.submitting', { n: submitted, total: pending.length + submitted }) : failedIds.size ? t('plan.rerunFailed') : pending.length < c.shots.length ? t('plan.runRest') : t('plan.runAll')}
              onGenerate={() => run(c, pending)}
              onGetCredits={() => openModal('topup', { needed: toRunCost, balance })}
              testId="agent-run-all"
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}

function ShotRow({ s, editable, onChange, onRemove, locale }: { s: AgentShot; editable: boolean; onChange: (s: AgentShot) => void; onRemove: () => void; locale: string }) {
  const t = useTranslations('agent');
  const [open, setOpen] = React.useState(false);
  const [prompt, setPrompt] = React.useState(s.prompt);
  React.useEffect(() => setPrompt(s.prompt), [s.prompt]);
  const catalog = useCatalog();
  // only models switched on right now (live catalog), plus the shot's current model so the select never goes blank
  const choices = VIDEO_MODELS.filter((m) => m.slug === s.model || (modelAvailable(catalog.data, m.slug, true) && !modelHidden(catalog.data, m)));
  const model = VIDEO_MODELS.find((m) => m.slug === s.model);
  return (
    <li className="rounded-md bg-surface-2 p-3" data-testid={`agent-shot-${s.n}`}>
      <div className="flex items-center gap-3">
        <span className="grid size-8 shrink-0 place-items-center rounded-sm bg-surface-3 font-mono text-[13px] text-text">{s.n}</span>
        <span className="min-w-0 flex-1 truncate t-label text-text">{l10n(s.title, locale)}</span>
        <Credits value={s.cost} className="text-ember-ink" />
        {editable ? (
          <div className="flex shrink-0 gap-0.5">
            <button type="button" onClick={() => setOpen((v) => !v)} className="grid size-10 place-items-center rounded-md text-text-muted hover:bg-surface-3 hover:text-text" aria-label={t('plan.edit', { n: s.n })} aria-expanded={open} data-testid={`agent-shot-edit-${s.n}`}>
              {open ? <ChevronDown className="size-4" /> : <Pencil className="size-4" />}
            </button>
            <button type="button" onClick={onRemove} className="grid size-10 place-items-center rounded-md text-text-muted hover:bg-surface-3 hover:text-danger" aria-label={t('plan.remove', { n: s.n })} data-testid={`agent-shot-remove-${s.n}`}>
              <Trash2 className="size-4" />
            </button>
          </div>
        ) : null}
      </div>
      <div className="mt-2 flex flex-col gap-1 sm:ps-11">
        <span className="t-caption text-text-muted"><span>{model?.name ?? s.model}</span> · <span className="font-mono" dir="ltr">{s.duration}s · {s.aspectRatio}</span></span>
        <p className="t-caption text-text-muted">{l10n(s.description, locale)}</p>
        {!open ? <p className="line-clamp-2 font-mono text-[12px] leading-5 text-text-muted" dir="ltr">{s.prompt}</p> : null}
      </div>
      {open && editable ? (
        <div className="mt-3 flex flex-col gap-3 sm:ps-11">
          <Textarea rows={3} value={prompt} onChange={(e) => setPrompt(e.target.value)} maxLength={1200} dir="ltr" aria-label={t('plan.prompt')} className="font-mono text-[12px]" />
          <div className="grid grid-cols-2 gap-2">
            <Select ariaLabel={t('plan.model')} value={s.model} onValueChange={(v) => onChange({ ...s, prompt, model: v })} options={choices.map((m) => ({ value: m.slug, label: m.name }))} />
            <Select ariaLabel={t('plan.duration')} value={String(s.duration)} onValueChange={(v) => onChange({ ...s, prompt, duration: Number(v) })} options={(model ? durationsFor(model, s.resolution ?? model.resolutions[0]) : DURATIONS).map((d) => ({ value: String(d), label: `${d}s` }))} />
          </div>
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => { setPrompt(s.prompt); setOpen(false); }}>{t('plan.cancel')}</Button>
            <Button size="sm" variant="secondary" disabled={prompt.trim().length < 3} onClick={() => { onChange({ ...s, prompt: prompt.trim() }); setOpen(false); }} data-testid={`agent-shot-save-${s.n}`}><Check />{t('plan.save')}</Button>
          </div>
        </div>
      ) : null}
    </li>
  );
}

/** Live progress of a "Run all" in the thread. */
export function RunCard({ c }: { c: Conversation }) {
  const t = useTranslations('agent');
  const locale = useLocale();
  const shots = c.shots.filter((s) => s.generationId);
  const results = useShotGenerations(shots.map((s) => s.generationId!));
  const gens = results.map((r) => r.data);
  const done = gens.filter((g) => g?.status === 'succeeded').length;
  const failed = gens.filter((g) => g && (g.status === 'failed' || g.status === 'canceled')).length;
  const pct = shots.length ? Math.round(gens.reduce((a, g) => a + (g ? (g.status === 'succeeded' || g.status === 'failed' ? 100 : g.progress) : 0), 0) / shots.length) : 0;
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-line bg-surface-1 p-3 md:p-4" data-testid="agent-run" data-done={done} data-failed={failed}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="t-label text-text">{done + failed === shots.length && shots.length ? t('run.finished', { done, total: shots.length }) : t('run.progress', { done, total: shots.length })}</span>
        <span className="font-mono t-caption text-text-muted" dir="ltr">{pct}%</span>
      </div>
      <Progress value={pct} />
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {shots.map((s, i) => <RunTile key={s.id} n={s.n} title={l10n(s.title, locale)} g={gens[i]} ratio={s.aspectRatio} />)}
      </ul>
    </div>
  );
}

function RunTile({ n, title, g, ratio }: { n: number; title: string; g?: Generation; ratio: string }) {
  const t = useTranslations('agent');
  const out = g?.outputs[0];
  const [w, h] = ratio.split(':').map(Number);
  return (
    <li className="flex flex-col gap-1.5" data-testid={`agent-run-${n}`} data-status={g?.status ?? 'queued'}>
      <div className="relative overflow-hidden rounded-md bg-surface-2" style={{ aspectRatio: `${w || 16} / ${h || 9}` }}>
        {g?.status === 'succeeded' && out ? (
          <MediaTile kind={out.kind} src={out.url} poster={out.thumbUrl} reveal className="absolute inset-0" rounded={false} />
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-2 text-center">
            {g?.status === 'failed' || g?.status === 'canceled' ? (
              <>
                <AlertTriangle className="size-5 text-danger" />
                <span className="t-caption text-danger">{t('run.failed')}</span>
                {g.refunded ? <span className="t-caption text-text-muted">{t('run.refunded')} <Credits value={g.cost} /></span> : null}
              </>
            ) : (
              <>
                <span className="t-caption text-text-muted">{g?.status === 'running' ? t('run.running') : t('run.queued')}</span>
                <div className="w-3/4"><Progress value={g?.progress ?? 0} /></div>
                <span className="font-mono t-caption text-text-muted" dir="ltr">{g?.progress ?? 0}%</span>
              </>
            )}
          </div>
        )}
      </div>
      <span className={cn('truncate t-caption', g?.status === 'succeeded' ? 'text-text' : 'text-text-muted')}>
        <span className="font-mono">#{n}</span> {title}
      </span>
    </li>
  );
}
