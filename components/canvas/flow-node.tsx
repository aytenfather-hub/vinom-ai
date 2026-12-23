'use client';
import * as React from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import { useLocale, useTranslations } from 'next-intl';
import { AlertTriangle, Check, Clapperboard, ImageIcon, Maximize2, Settings2, Type, X } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/menu';
import { Segmented, Select, Progress } from '@/components/ui/controls';
import { Credits } from '@/components/ui/spark';
import { MediaTile } from '@/components/media/media-tile';
import { GenArt } from '@/components/media/gen-art';
import { models } from '@/lib/catalog/models';
import { modelAvailable, modelHidden, useCatalog } from '@/lib/api/catalog';
import { cn } from '@/lib/utils';
import type { CanvasNode, CanvasNodeData, Issue, NodeKind } from './graph';

export interface CanvasCtx {
  update: (id: string, patch: Partial<CanvasNodeData>) => void;
  remove: (id: string) => void;
  quotes: Record<string, number | null | undefined>;
  issues: Record<string, Issue | undefined>;
  kinds: Record<string, string | null>;
  readOnly: boolean;
  running: boolean;
}
export const CanvasContext = React.createContext<CanvasCtx | null>(null);
const useCanvas = () => React.useContext(CanvasContext)!;

export const IMAGE_MODELS = models.filter((m) => m.kind === 'image' && m.capabilities.includes('text-to-image') && !m.comingSoon);
export const VIDEO_MODELS = models.filter((m) => m.kind === 'video' && m.capabilities.includes('text-to-video') && !m.comingSoon);
const RATIOS = ['16:9', '9:16', '1:1'];
const DURATIONS = [3, 5, 8, 10];

export const KIND_ICON: Record<NodeKind, React.ComponentType<{ className?: string }>> = { prompt: Type, image: ImageIcon, video: Clapperboard, upscale: Maximize2 };

export function NodeStatus({ d }: { d: CanvasNodeData }) {
  const t = useTranslations('canvas');
  const s = d.status ?? 'idle';
  if (d.kind === 'prompt' || s === 'idle') return null;
  const tone = s === 'succeeded' ? 'text-success' : s === 'failed' || s === 'canceled' ? 'text-danger' : 'text-text-muted';
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-[6px] bg-surface-3 px-1.5 py-0.5 text-[11px] font-semibold', tone)} data-testid="node-status" data-status={s}>
      {s === 'succeeded' ? <Check className="size-3" /> : s === 'failed' || s === 'canceled' ? <AlertTriangle className="size-3" /> : null}
      {t(`status.${s}`)}
      {s === 'running' ? <span className="font-mono" dir="ltr">{d.progress ?? 0}%</span> : null}
    </span>
  );
}

/** Models the live catalog serves right now (the node's current model stays listed so the select shows it). */
function useModelChoices(list: typeof IMAGE_MODELS, current?: string) {
  const catalog = useCatalog();
  return list.filter((m) => m.slug === current || (modelAvailable(catalog.data, m.slug, true) && !modelHidden(catalog.data, m)));
}

export function NodeSettings({ id, d, kindIn }: { id: string; d: CanvasNodeData; kindIn?: string | null }) {
  const t = useTranslations('canvas');
  const { update } = useCanvas();
  const imageModels = useModelChoices(IMAGE_MODELS, d.model);
  const videoModels = useModelChoices(VIDEO_MODELS, d.model);
  if (d.kind === 'image')
    return (
      <div className="flex flex-col gap-3">
        <label className="flex flex-col gap-1.5 t-caption text-text-muted">{t('settings.model')}
          <Select ariaLabel={t('settings.model')} value={d.model} onValueChange={(v) => update(id, { model: v })} options={imageModels.map((m) => ({ value: m.slug, label: m.name }))} />
        </label>
        <div className="flex flex-col gap-1.5 t-caption text-text-muted">{t('settings.aspect')}
          <Segmented size="sm" ariaLabel={t('settings.aspect')} value={d.aspectRatio ?? '16:9'} onChange={(v) => update(id, { aspectRatio: v })} options={RATIOS.map((r) => ({ value: r, label: r }))} />
        </div>
      </div>
    );
  if (d.kind === 'video')
    return (
      <div className="flex flex-col gap-3">
        <label className="flex flex-col gap-1.5 t-caption text-text-muted">{t('settings.model')}
          <Select ariaLabel={t('settings.model')} value={d.model} onValueChange={(v) => update(id, { model: v })} options={videoModels.map((m) => ({ value: m.slug, label: m.name }))} />
        </label>
        <div className="flex flex-col gap-1.5 t-caption text-text-muted">{t('settings.duration')}
          <Segmented size="sm" ariaLabel={t('settings.duration')} value={d.duration ?? 5} onChange={(v) => update(id, { duration: v })} options={DURATIONS.map((x) => ({ value: x, label: `${x}s` }))} />
        </div>
        <div className="flex flex-col gap-1.5 t-caption text-text-muted">{t('settings.aspect')}
          <Segmented size="sm" ariaLabel={t('settings.aspect')} value={d.aspectRatio ?? '16:9'} onChange={(v) => update(id, { aspectRatio: v })} options={RATIOS.map((r) => ({ value: r, label: r }))} />
        </div>
      </div>
    );
  if (d.kind === 'upscale')
    return (
      <div className="flex flex-col gap-3">
        {kindIn === 'video' ? (
          <p className="t-caption text-text-muted">{t('settings.upscaleVideo')}</p>
        ) : (
          <div className="flex flex-col gap-1.5 t-caption text-text-muted">{t('settings.scale')}
            <Segmented size="sm" ariaLabel={t('settings.scale')} value={d.scale ?? 2} onChange={(v) => update(id, { scale: v })} options={[{ value: 2 as const, label: '2×' }, { value: 4 as const, label: '4×' }]} />
          </div>
        )}
      </div>
    );
  return null;
}

export function summary(d: CanvasNodeData, kindIn: string | null | undefined, t: (k: string) => string) {
  if (d.kind === 'image') return `${models.find((m) => m.slug === d.model)?.name ?? d.model} · ${d.aspectRatio}`;
  if (d.kind === 'video') return `${models.find((m) => m.slug === d.model)?.name ?? d.model} · ${d.duration}s · ${d.aspectRatio}`;
  if (d.kind === 'upscale') return kindIn === 'video' ? `${t('settings.toVideo')} · 1080p` : kindIn === 'image' ? `${t('settings.toImage')} · ${d.scale ?? 2}×` : t('settings.connectInput');
  return '';
}

/** One node component for all kinds (custom node type 'vinom'). */
export function FlowNode({ id, data: d, selected }: NodeProps<CanvasNode>) {
  const t = useTranslations('canvas');
  const locale = useLocale();
  const { update, remove, quotes, issues, kinds, readOnly, running } = useCanvas();
  const Icon = KIND_ICON[d.kind];
  const issue = issues[id];
  const cost = quotes[id];
  const kindIn = kinds[id];
  const ratio = d.kind === 'upscale' ? undefined : d.aspectRatio;
  const [w, h] = (ratio ?? '16:9').split(':').map(Number);

  return (
    <div
      dir={locale === 'ar' ? 'rtl' : 'ltr'}
      className={cn('w-64 rounded-md border bg-surface-1 shadow-pop transition-colors', selected ? 'border-text' : issue ? 'border-danger' : 'border-line')}
      data-testid={`node-${d.kind}`}
      data-node-id={id}
    >
      {d.kind !== 'prompt' ? <Handle type="target" position={Position.Left} className="!size-3 !border-2 !border-ink !bg-text-muted" aria-label={t('handles.in')} /> : null}
      <div className="flex items-center gap-2 border-b border-line px-2.5 py-2">
        <span className="grid size-6 place-items-center rounded-sm bg-surface-3"><Icon className="size-3.5 text-text" /></span>
        <span className="t-label text-text">{t(`nodes.${d.kind}`)}</span>
        <NodeStatus d={d} />
        <span className="ms-auto flex items-center">
          {d.kind !== 'prompt' && !readOnly ? (
            <Popover>
              <PopoverTrigger className="nodrag grid size-7 place-items-center rounded-sm text-text-muted hover:bg-surface-2 hover:text-text disabled:opacity-40" aria-label={t('settings.open')} disabled={running} data-testid="node-settings">
                <Settings2 className="size-4" />
              </PopoverTrigger>
              <PopoverContent className="w-64" align="end">
                <div className="mb-2 t-label">{t(`nodes.${d.kind}`)} · {t('settings.title')}</div>
                <NodeSettings id={id} d={d} kindIn={kindIn} />
              </PopoverContent>
            </Popover>
          ) : null}
          {!readOnly ? (
            <button type="button" onClick={() => remove(id)} disabled={running} className="nodrag grid size-7 place-items-center rounded-sm text-text-muted hover:bg-surface-2 hover:text-danger disabled:opacity-40" aria-label={t('remove')}>
              <X className="size-4" />
            </button>
          ) : null}
        </span>
      </div>

      <div className="flex flex-col gap-2 p-2.5">
        {d.kind === 'prompt' ? (
          <textarea
            value={d.text ?? ''}
            onChange={(e) => update(id, { text: e.target.value })}
            readOnly={readOnly || running}
            rows={4}
            maxLength={1200}
            placeholder={t('promptPh')}
            aria-label={t('nodes.prompt')}
            className="nodrag nowheel w-full resize-none rounded-sm border border-line bg-surface-2 p-2 text-[13px] leading-5 text-text outline-none placeholder:text-text-muted/70 focus:border-ultra"
            data-testid="node-prompt-input"
          />
        ) : (
          <>
            <span className="truncate t-caption text-text-muted" dir="ltr">{summary(d, kindIn, t)}</span>
            <div className="relative overflow-hidden rounded-sm bg-surface-2" style={{ aspectRatio: `${w || 16} / ${h || 9}` }}>
              {d.output ? (
                <MediaTile kind={d.output.kind} src={d.output.url} poster={d.output.thumbUrl} className="absolute inset-0" rounded={false} reveal={d.status === 'succeeded'} />
              ) : (
                <GenArt seed={`${id}-${d.kind}`} className="absolute inset-0 opacity-25" />
              )}
              {d.status === 'running' || d.status === 'queued' ? (
                <div className="absolute inset-x-2 bottom-2"><Progress value={d.progress ?? 0} /></div>
              ) : null}
            </div>
          </>
        )}
        <div className="flex min-h-5 items-center justify-between gap-2 t-caption">
          {issue ? (
            <span className="inline-flex items-center gap-1 text-danger"><AlertTriangle className="size-3" />{t(`issues.${issue}`)}</span>
          ) : d.status === 'failed' && d.refunded ? (
            <span className="text-text-muted">{t('refunded')} <Credits value={d.cost ?? 0} /></span>
          ) : d.kind === 'prompt' ? (
            <span className="text-text-muted">{t('free')}</span>
          ) : (
            <span className="text-text-muted">{t('perRun')}</span>
          )}
          {d.kind !== 'prompt' ? (cost != null ? <Credits value={cost} className="text-ember-ink" /> : <span className="text-text-muted">—</span>) : null}
        </div>
      </div>
      <Handle type="source" position={Position.Right} className="!size-3 !border-2 !border-ink !bg-text" aria-label={t('handles.out')} />
    </div>
  );
}
