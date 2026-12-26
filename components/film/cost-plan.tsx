'use client';
/**
 * film.cost_plan · before "Generate all": the whole film's price for every video model, as a cheap 480p draft and
 * as the final, from the server (the same quote() that charges). The person picks a model and starts the draft or
 * the final from here. Nothing is spent by opening it.
 */
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Lightbulb, Loader2, Lock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Credits } from '@/components/ui/spark';
import { api } from '@/lib/api/client';
import { cn } from '@/lib/utils';
import { chargedPart, type EstimateRow, type ShotMade } from '@/lib/film-estimate';
import { DRAFT_RESOLUTION, type FilmSettings } from './types';

interface Estimate { rows: EstimateRow[]; cheapestDraft: string | null; ids?: string[]; shots: number; seconds: number }

export function CostPlanDialog({ open, onOpenChange, projectId, shotIds, made, settings, balance, onStart, onTopUp, onUpgrade }: {
  open: boolean; onOpenChange: (v: boolean) => void; projectId: string; shotIds: string[]; settings: FilmSettings; balance: number | null;
  /** what each shot already has, so the price shown is only the shots that will really be sent */
  made: Record<string, ShotMade>;
  /** start the queue with these settings (model, resolution) */
  /** kind 'draft': a one-off 480p pass (the film keeps its own resolution); 'final': the film's model and resolution */
  onStart: (s: { model: string; resolution: FilmSettings['resolution'] }, credits: number, kind: 'draft' | 'final') => void;
  onTopUp: (needed: number) => void; onUpgrade: () => void;
}) {
  const t = useTranslations('film');
  const key = shotIds.join(',');
  const q = useQuery({
    queryKey: ['film-estimate', projectId, key, settings.model, settings.resolution],
    queryFn: () => api<Estimate>(`/api/film/projects/${projectId}/estimate`, { body: { shotIds } }),
    enabled: open && shotIds.length > 0,
    staleTime: 30_000,
    retry: 1,
  });
  const [pick, setPick] = React.useState<string>(settings.model);
  React.useEffect(() => { if (open) setPick(settings.model); }, [open, settings.model]);
  const rows = q.data?.rows ?? [];
  const ids = q.data?.ids ?? [];
  // the charge = only the shots the queue will send (same rule as the editor); shown everywhere instead of the whole film
  const charge = (r: EstimateRow | undefined, kind: 'draft' | 'final') => (r ? chargedPart(kind === 'draft' ? r.draft : r.final, ids, made, kind, r.slug) : null);
  // the default is the film's model only when it can run now; otherwise the cheapest working one (never a model under maintenance)
  const usable = rows.filter((r) => r.available);
  const row = usable.find((r) => r.slug === pick) ?? usable.find((r) => r.slug === settings.model) ?? [...usable].sort((a, b) => (charge(a, 'draft')?.credits ?? charge(a, 'final')?.credits ?? 1e9) - (charge(b, 'draft')?.credits ?? charge(b, 'final')?.credits ?? 1e9))[0];
  const currentDown = rows.some((r) => r.slug === settings.model && !r.available);
  const currentName = rows.find((r) => r.slug === settings.model)?.name ?? settings.model;
  const cheap = rows.filter((r) => r.available && r.draft).map((r) => ({ r, c: charge(r, 'draft')! })).filter((x) => x.c.n > 0).sort((a, b) => a.c.credits - b.c.credits)[0];
  const draftNow = charge(row, 'draft');
  const finalNow = charge(row, 'final');

  const start = (kind: 'draft' | 'final') => {
    const part = kind === 'draft' ? row?.draft : row?.final;
    const c = kind === 'draft' ? draftNow : finalNow;
    if (!row || !part || !c || c.n === 0) return;
    if (balance != null && balance < c.credits) return onTopUp(c.credits);
    onStart({ model: row.slug, resolution: part.resolution as FilmSettings['resolution'] }, c.credits, kind);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg" data-testid="cost-plan">
        <DialogHeader>
          <DialogTitle>{t('cost.title')}</DialogTitle>
          <DialogDescription>{q.data ? t('cost.body', { n: q.data.shots, s: q.data.seconds }) : t('cost.loading')}</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-3">
          {q.isLoading && <div className="grid h-40 place-items-center"><Loader2 className="size-5 animate-spin text-text-muted" aria-label={t('cost.loading')} /></div>}
          {q.isError && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-line p-3 t-caption" role="alert">
              <span className="inline-flex items-center gap-2"><AlertTriangle className="size-4 text-warning" />{t('cost.error')}</span>
              <Button variant="secondary" size="sm" onClick={() => q.refetch()}>{t('cost.retry')}</Button>
            </div>
          )}
          {q.data && rows.length > 0 && !usable.length && (
            <p className="flex items-start gap-2 rounded-md border border-warning/40 bg-warning/10 p-3 t-caption" role="alert" data-testid="cost-all-down">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" />{t('cost.allDown')}
            </p>
          )}
          {currentDown && row && (
            <p className="flex items-start gap-2 rounded-md border border-warning/40 bg-warning/10 p-3 t-caption" role="status" data-testid="cost-current-down">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" />{t('cost.currentDown', { model: currentName, other: row.name })}
            </p>
          )}
          {cheap && (
            <p className="flex items-start gap-2 rounded-md bg-surface-2 p-3 t-caption" data-testid="cost-tip">
              <Lightbulb className="mt-0.5 size-4 shrink-0 text-ember-ink" />
              <span>{t('cost.tip', { model: cheap.r.name, n: cheap.c.credits })}</span>
            </p>
          )}
          {rows.length > 0 && (
            <div className="overflow-x-auto rounded-md border border-line">
              <table className="w-full min-w-[300px] text-start t-caption">
                <thead className="bg-surface-2 text-text-muted">
                  <tr><th className="px-2 py-2 sm:px-3 text-start font-medium">{t('cost.model')}</th><th className="px-2 py-2 sm:px-3 text-start font-medium">{t('cost.draft', { r: DRAFT_RESOLUTION })}</th><th className="px-2 py-2 sm:px-3 text-start font-medium">{t('cost.final')}</th></tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.slug} className={cn('border-t border-line', r.slug === row?.slug && 'bg-surface-3/60', !r.available && 'opacity-60')}>
                      <td className="px-2 py-2 sm:px-3">
                        <label className="flex min-h-[32px] cursor-pointer items-center gap-2">
                          <input type="radio" name="cost-model" value={r.slug} checked={r.slug === row?.slug} disabled={!r.available} onChange={() => setPick(r.slug)} className="size-4 accent-[var(--color-text)]" />
                          <span className="font-medium text-text">{r.name}</span>
                          {r.slug === settings.model && <span className="rounded-full bg-surface-3 px-1.5 text-[11px] text-text-muted">{t('cost.current')}</span>}
                          {!r.available && <span className="text-[11px] text-warning">{t('cost.maintenance')}</span>}
                        </label>
                      </td>
                      <td className="px-2 py-2 sm:px-3">{r.draft ? <Credits value={charge(r, 'draft')!.credits} /> : <span className="text-[11px] text-text-muted">{t('cost.noDraft')}</span>}</td>
                      <td className="px-2 py-2 sm:px-3">
                        {r.final ? <span className="inline-flex flex-col items-start gap-0.5 sm:flex-row sm:items-center sm:gap-1.5"><Credits value={charge(r, 'final')!.credits} /><span className="font-mono text-[11px] text-text-muted" dir="ltr">{r.final.resolution}</span></span>
                          : r.finalBlocked === 'resolution_locked' ? <button type="button" onClick={onUpgrade} className="inline-flex items-center gap-1 text-text-muted underline-offset-2 hover:underline"><Lock className="size-3" />{t('cost.locked')}</button>
                            : <span className="text-text-muted">—</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {!!draftNow?.skipped && <p className="t-caption text-text-muted" data-testid="cost-skipped">{t('cost.skipped', { n: draftNow.n, done: draftNow.skipped })}</p>}
          {balance != null && <p className="t-caption text-text-muted">{t('cost.balance', { n: balance })}</p>}
          <p className="t-caption text-text-muted">{t('cost.refund')}</p>
        </DialogBody>
        <DialogFooter className="flex-wrap gap-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>{t('editor.cancel')}</Button>
          <Button variant="secondary" disabled={!row?.draft || !row.available || !draftNow?.n} onClick={() => start('draft')} data-testid="cost-draft">
            {t('cost.startDraft')}{!!draftNow?.n && <Credits value={draftNow.credits} className="text-ember-ink" />}
          </Button>
          <Button disabled={!row?.final || !row.available || !finalNow?.n} onClick={() => start('final')} data-testid="cost-final">
            {t('cost.startFinal')}{!!finalNow?.n && <Credits value={finalNow.credits} />}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
