'use client';
import { localizeServerMessage } from '@/lib/api/server-messages';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { motion } from 'motion/react';
import { toast } from 'sonner';
import {
  AlertTriangle, Copy, Download, Expand, Heart, Info, MoreHorizontal, Pencil, Play, RotateCcw, Share2, Trash2, Maximize, Mic, StretchHorizontal, X as XIcon, Globe, PenLine,
} from 'lucide-react';
import { Link, useRouter } from '@/i18n/navigation';
import { appealHref } from '@/lib/support/appeal';
import { MediaTile } from '@/components/media/media-tile';
import { MediaViewer } from '@/components/media/media-viewer';
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger, Popover, PopoverContent, PopoverTrigger, Tooltip } from '@/components/ui/menu';
import { Progress } from '@/components/ui/controls';
import { Credits } from '@/components/ui/spark';
import { DemoTag } from '@/components/ui/badge';
import { ConfirmDialog } from '@/components/ui/dialog';
import { CaptionDialog } from '@/components/studio/caption-dialog';
import { useFeature, useFlags } from '@/lib/api/catalog';
import { notReady } from '@/config/availability';
import { EDIT_IMAGE_MODEL } from '@/lib/catalog/tools';
import { useCreateGeneration, useGenerationActions } from '@/lib/api/hooks';
import { getModel } from '@/lib/catalog/models';
import { cn, fmtDate, fmtRelative } from '@/lib/utils';
import type { Generation, MediaOutput } from '@/lib/types';
import { ratioLabel } from '@/lib/ratio';

export type ResultAction = 'favorite' | 'copy' | 'download' | 'rerun' | 'upscale' | 'edit' | 'animate' | 'changeVoice' | 'extend' | 'publish' | 'delete' | 'details';
export const imageActions: ResultAction[] = ['favorite', 'copy', 'download', 'rerun', 'upscale', 'edit', 'animate', 'publish', 'details', 'delete'];
export const videoActions: ResultAction[] = ['favorite', 'copy', 'download', 'rerun', 'changeVoice', 'extend', 'upscale', 'publish', 'details', 'delete'];
export const audioActions: ResultAction[] = ['favorite', 'copy', 'download', 'rerun', 'publish', 'details', 'delete'];

/** "Ember Motion 2 · 8s · 16:9 · 1080p" */
/** Model · duration · ratio · size. Once the file exists its real ratio and pixels are shown, not what was asked for. */
export function genCaption(g: Generation, index = 0) {
  const p = g.params as Record<string, unknown>;
  const label = getModel(g.model)?.name ?? (typeof p.app === 'string' ? p.app : typeof p.tool === 'string' ? p.tool : typeof p.op === 'string' ? p.op : g.tool);
  const parts = [label.replace(/-/g, ' ')];
  if (p.duration) parts.push(`${p.duration}s`);
  const o = g.outputs?.[index] ?? g.outputs?.[0];
  if (o?.width && o?.height && o.kind !== 'audio') {
    parts.push(ratioLabel(o.width, o.height), `\u2066${o.width}×${o.height}\u2069`); // isolated: stays left-to-right inside Arabic text
  } else {
    if (p.aspectRatio) parts.push(String(p.aspectRatio));
    if (p.resolution) parts.push(String(p.resolution));
  }
  return parts.join(' · ');
}

export function StatusLine({ g }: { g: Generation }) {
  const t = useTranslations('credits');
  if (g.status === 'queued') return <span className="inline-flex items-center gap-1.5 t-caption text-text-muted" data-status="queued">{t('status.queued')}<Dots /></span>;
  if (g.status === 'running') return <span className="t-caption text-text" data-status="running" dir="ltr">{t('status.running')} {g.progress}%</span>;
  if (g.status === 'failed') return <span className="inline-flex items-center gap-1.5 t-caption text-danger" data-status="failed"><AlertTriangle className="size-3.5" />{t('status.failed')} · {t('status.refunded', { n: g.cost })}</span>;
  if (g.status === 'canceled') return <span className="t-caption text-text-muted" data-status="canceled">{t('status.canceled')} · {t('status.refunded', { n: g.cost })}</span>;
  return null;
}
export function Dots() {
  return <span className="inline-flex gap-0.5" aria-hidden>{[0, 1, 2].map((i) => <span key={i} className="size-1 animate-dot rounded-full bg-current" style={{ animationDelay: `${i * 0.15}s` }} />)}</span>;
}

/** Placeholder while a job is queued / running (progress bar = ember). */
export function PendingTile({ g, ratio }: { g: Generation; ratio: string }) {
  const t = useTranslations('credits');
  const { cancel } = useGenerationActions();
  const [a, b] = ratio === 'auto' ? [16, 9] : ratio.split(':').map(Number);
  return (
    <div className="relative flex flex-col items-center justify-center gap-3 overflow-hidden rounded-md bg-surface-2 p-4" style={{ aspectRatio: `${a || 1} / ${b || 1}` }} data-testid="pending-tile">
      <div className="absolute inset-0 animate-shimmer bg-[linear-gradient(110deg,transparent_30%,color-mix(in_oklab,var(--surface-3)_80%,transparent)_50%,transparent_70%)] bg-[length:200%_100%]" />
      <span className="relative t-label text-text">{g.status === 'queued' ? t('status.queued') : `${g.progress}%`}</span>
      {g.status === 'running' ? <Progress value={g.progress} className="relative w-2/3" /> : <span className="relative text-text-muted"><Dots /></span>}
      {g.etaSec ? <span className="relative t-caption text-text-muted" dir="ltr">~{g.etaSec}s</span> : null}
      <button type="button" onClick={() => cancel.mutate(g.id)} className="relative t-caption text-text-muted underline-offset-2 hover:text-text hover:underline">{t('cancel')}</button>
    </div>
  );
}

/** A result stopped by a safety filter (ours or the model's): the user can ask a person to review it (Terms 12.2). */
const BLOCKED_ERROR = /blocked|safety filter|not allowed/i;
/** Failures whose message tells the user what to change: shown as is (localized) instead of the generic line. */
const EXPLAINED_ERROR = /^(The description has words the generator|The sound generator could not use|We could not make this sound|No speech was found)/;

export function FailedTile({ g, ratio }: { g: Generation; ratio: string }) {
  const t = useTranslations('credits');
  const ta = useTranslations('common.appeal');
  const [a, b] = ratio === 'auto' ? [16, 9] : ratio.split(':').map(Number);
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-md border border-line bg-surface-1 p-4 text-center" style={{ aspectRatio: `${a || 1} / ${b || 1}` }} data-testid="failed-tile">
      <AlertTriangle className="size-6 text-danger" />
      <span className="t-label text-danger">{g.status === 'canceled' ? t('status.canceled') : t('status.failed')}</span>
      <span className="t-caption text-text-muted">{t('status.refunded', { n: g.cost })}</span>
      {g.error && g.status !== 'canceled' && EXPLAINED_ERROR.test(g.error) ? (
        <span className="line-clamp-4 t-caption text-text" data-testid="failed-reason">{localizeServerMessage(g.error).replace(/\s*(Your credits were refunded\.|رجّعنا رصيدك\.)\s*$/, '')}</span>
      ) : g.error ? <span className="line-clamp-2 t-caption text-text-muted" title={localizeServerMessage(g.error)}>{g.status === 'canceled' ? null : t('status.failedReason')}</span> : null}
      {g.status === 'failed' && g.error && BLOCKED_ERROR.test(g.error) ? (
        <Link href={appealHref('result', g.id)} className="t-caption text-text underline underline-offset-2 hover:text-ultra" data-testid="appeal-link">{ta('cta')}</Link>
      ) : null}
    </div>
  );
}

/**
 * Actions for one generation/output. Hover toolbar on desktop, "…" menu everywhere.
 */
export function ResultActions({ g, output, actions, onExpand, onRerun, className }: {
  g: Generation; output?: MediaOutput; actions: ResultAction[]; onExpand?: () => void; onRerun?: (g: Generation) => void; className?: string;
}) {
  const t = useTranslations('studio');
  const tc = useTranslations('common');
  const locale = useLocale();
  const router = useRouter();
  const act = useGenerationActions();
  const create = useCreateGeneration();
  const [confirm, setConfirm] = React.useState(false);
  const [captionOpen, setCaptionOpen] = React.useState(false);
  const writerOn = useFeature('agent.writer');
  // Extend / Change voice run on Edit Video, which is hidden until `ready.video_edit` is on (config/availability)
  const flags = useFlags();
  const has = (a: ResultAction) => actions.includes(a) && !((a === 'extend' || a === 'changeVoice') && notReady('edit-video', flags));
  const url = output?.url ?? g.outputs[0]?.url;

  const rerun = () => {
    if (onRerun) return onRerun(g);
    create.mutate({ tool: g.tool, prompt: g.prompt, negativePrompt: g.negativePrompt, params: getModel(g.model) ? { model: g.model, ...g.params } : g.params, inputs: g.inputs }, { onSuccess: () => toast.success(t('toast.rerun')) });
  };
  const download = () => {
    if (!url) return;
    const a = document.createElement('a');
    a.href = url; a.download = url.split('/').pop() ?? 'vinom'; document.body.appendChild(a); a.click(); a.remove();
  };
  const copy = async () => { await navigator.clipboard?.writeText(g.prompt).catch(() => {}); toast.success(tc('copied')); };
  const go = (href: string) => router.push(href);

  const items: { key: ResultAction; icon: React.ReactNode; label: string; onClick: () => void; danger?: boolean }[] = [];
  if (has('rerun')) items.push({ key: 'rerun', icon: <RotateCcw />, label: t('actions.rerun'), onClick: rerun });
  if (has('upscale') && url) items.push({ key: 'upscale', icon: <Maximize />, label: t('actions.upscale'), onClick: () => go(`/app/edit/${output?.kind === 'video' || g.outputs[0]?.kind === 'video' ? 'upscale-video' : 'upscale-image'}?src=${encodeURIComponent(url)}`) });
  if (has('edit') && url) items.push({ key: 'edit', icon: <Pencil />, label: t('actions.edit'), onClick: () => go(`/app/image?model=${EDIT_IMAGE_MODEL}&ref=${encodeURIComponent(url)}`) });
  if (has('animate') && url) items.push({ key: 'animate', icon: <Play />, label: t('actions.animate'), onClick: () => go(`/app/video?start=${encodeURIComponent(url)}`) });
  if (has('changeVoice') && url) items.push({ key: 'changeVoice', icon: <Mic />, label: t('actions.changeVoice'), onClick: () => go(`/app/video?tab=edit&op=voice&src=${encodeURIComponent(url)}`) });
  if (has('extend') && url) items.push({ key: 'extend', icon: <StretchHorizontal />, label: t('actions.extend'), onClick: () => go(`/app/video?tab=edit&op=extend&src=${encodeURIComponent(url)}`) });
  if (has('publish') && g.status === 'succeeded') items.push({ key: 'publish', icon: <Globe />, label: g.published ? t('actions.unpublish') : t('actions.publish'), onClick: () => act.publish.mutate({ id: g.id, published: !g.published }, { onSuccess: () => toast.success(g.published ? t('toast.unpublished') : t('toast.published')) }) });

  return (
    <div className={cn('flex items-center gap-1', className)}>
      {onExpand && <IconBtn label={t('actions.expand')} onClick={onExpand}><Expand /></IconBtn>}
      {has('favorite') && (
        <IconBtn label={g.favorite ? t('actions.unfavorite') : t('actions.favorite')} onClick={() => act.favorite.mutate({ id: g.id, favorite: !g.favorite })} active={g.favorite}>
          <Heart className={cn(g.favorite && 'fill-current text-ember-ink')} />
        </IconBtn>
      )}
      {has('copy') && <IconBtn label={t('actions.copyPrompt')} onClick={copy}><Copy /></IconBtn>}
      {has('download') && url && <IconBtn label={tc('download')} onClick={download}><Download /></IconBtn>}
      {has('rerun') && <IconBtn label={t('actions.rerun')} onClick={rerun} className="max-sm:hidden"><RotateCcw /></IconBtn>}
      {has('details') && (
        <Popover>
          <Tooltip content={t('actions.details')}>
            <PopoverTrigger className="grid size-8 place-items-center rounded-sm text-text-muted hover:bg-surface-3 hover:text-text [&_svg]:size-4" aria-label={t('actions.details')}><Info /></PopoverTrigger>
          </Tooltip>
          <PopoverContent className="w-72" align="end">
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 t-caption">
              <dt className="text-text-muted">{t('model')}</dt><dd>{getModel(g.model)?.name ?? g.model}</dd>
              {Object.entries(g.params).filter(([k, v]) => v !== undefined && k !== 'model' && typeof v !== 'object').map(([k, v]) => (
                <React.Fragment key={k}><dt className="text-text-muted">{k}</dt><dd dir="ltr" className="text-start">{String(v)}</dd></React.Fragment>
              ))}
              <dt className="text-text-muted">{t('cost')}</dt><dd><Credits value={g.cost} /></dd>
              <dt className="text-text-muted">{t('created')}</dt><dd>{fmtDate(g.createdAt, locale, { dateStyle: 'medium', timeStyle: 'short' })}</dd>
            </dl>
            {g.prompt ? <p className="mt-2 border-t border-line pt-2 t-caption text-text-muted">{g.prompt}</p> : null}
            {g.demo ? <DemoTag className="mt-2 inline-block" /> : null}
          </PopoverContent>
        </Popover>
      )}
      <Menu>
        <MenuTrigger className="grid size-8 place-items-center rounded-sm text-text-muted hover:bg-surface-3 hover:text-text" aria-label={t('actions.more')} data-testid="result-more"><MoreHorizontal className="size-4" /></MenuTrigger>
        <MenuContent>
          {items.map((it) => <MenuItem key={it.key} onSelect={it.onClick}>{it.icon}{it.label}</MenuItem>)}
          {writerOn && g.status === 'succeeded' && <MenuItem onSelect={() => setCaptionOpen(true)} data-testid="result-caption"><PenLine />{t('writer.action')}</MenuItem>}
          {has('delete') && (<><MenuSeparator /><MenuItem onSelect={() => setConfirm(true)} className="text-danger"><Trash2 className="!text-danger" />{tc('delete')}</MenuItem></>)}
        </MenuContent>
      </Menu>
      {captionOpen && <CaptionDialog generationId={g.id} open={captionOpen} onOpenChange={setCaptionOpen} />}
      <ConfirmDialog open={confirm} onOpenChange={setConfirm} title={t('deleteTitle')} description={t('deleteBody')} confirmLabel={tc('delete')} cancelLabel={tc('cancel')} danger
        onConfirm={() => { act.remove.mutate(g.id); setConfirm(false); toast.success(t('toast.deleted')); }} />
    </div>
  );
}

function IconBtn({ label, onClick, children, active, className }: { label: string; onClick: () => void; children: React.ReactNode; active?: boolean; className?: string }) {
  return (
    <Tooltip content={label}>
      <button type="button" onClick={onClick} aria-label={label} aria-pressed={active} className={cn('grid size-8 place-items-center rounded-sm text-text-muted hover:bg-surface-3 hover:text-text [&_svg]:size-4', className)}>{children}</button>
    </Tooltip>
  );
}

/** Lightbox for one output (image/video/audio) with prompt + actions. */
export function Lightbox({ g, index = 0, onClose, actions }: { g: Generation; index?: number; onClose: () => void; actions: ResultAction[] }) {
  const t = useTranslations('studio');
  const [i, setI] = React.useState(index);
  const o = g.outputs[i];
  React.useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') setI((x) => Math.min(g.outputs.length - 1, x + 1));
      if (e.key === 'ArrowLeft') setI((x) => Math.max(0, x - 1));
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [g.outputs.length, onClose]);
  if (!o) return null;
  return (
    <motion.div role="dialog" aria-modal aria-label={t('actions.expand')} data-testid="lightbox" className="fixed inset-0 z-50 flex flex-col bg-ink/95 backdrop-blur" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.16 }}>
      <div className="flex items-center justify-between gap-3 border-b border-line p-3">
        <span className="truncate t-caption text-text-muted">{genCaption(g, index)}</span>
        <div className="flex items-center gap-1">
          <ResultActions g={g} output={o} actions={actions} />
          <button type="button" onClick={onClose} className="grid size-9 place-items-center rounded-md hover:bg-surface-2" aria-label={t('close')}><XIcon className="size-5" /></button>
        </div>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center p-2 sm:p-4" data-testid="lightbox-stage">
        {o.kind === 'audio' ? (
          <MediaTile kind="audio" src={o.url} controls className="h-48 w-full max-w-md bg-transparent" priority />
        ) : (
          <MediaViewer key={o.url} kind={o.kind} src={o.url} poster={o.kind === 'video' ? o.thumbUrl : undefined} width={o.width} height={o.height} alt={g.prompt} />
        )}
      </div>
      <div className="flex items-center gap-3 border-t border-line p-3">
        <p className="line-clamp-2 flex-1 t-body text-text-muted">{g.prompt}</p>
        {g.outputs.length > 1 && (
          <div className="flex gap-1.5">
            {g.outputs.map((x, k) => <button key={x.id} type="button" onClick={() => setI(k)} className={cn('size-10 overflow-hidden rounded-sm border-2', k === i ? 'border-text' : 'border-transparent opacity-60')}><img src={x.thumbUrl ?? x.url} alt="" className="size-full object-cover" /></button>)}
          </div>
        )}
      </div>
    </motion.div>
  );
}

export { fmtRelative };
export { Share2 };
