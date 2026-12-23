'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Check, ChevronDown, Lock, Search } from 'lucide-react';
import { Dialog, DialogBody, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Credits } from '@/components/ui/spark';
import { Segmented } from '@/components/ui/controls';
import { GenArt } from '@/components/media/gen-art';
import { models as allModels, type ModelDef } from '@/lib/catalog/models';
import { modelBase } from '@/config/pricing';
import { useCatalog, modelHidden } from '@/lib/api/catalog';
import { useMe } from '@/lib/api/hooks';
import { useUi } from '@/lib/stores/ui';
import { modelOpenFor } from '@/config/plan-models';
import { AutoPickPanel, type AutoContext } from '@/components/studio/auto-pick';
import { cn, l10n } from '@/lib/utils';
import type { MediaKind } from '@/lib/types';

const tagVariant = { new: 'new', fast: 'neutral', '4k': 'pro', pro: 'pro', sound: 'neutral', arabic: 'neutral' } as const;

export function ModelTags({ m, soon, paused }: { m: ModelDef; soon?: boolean; paused?: boolean }) {
  const t = useTranslations('studio');
  return (
    <span className="flex flex-wrap gap-1">
      {m.tags.map((tag) => <Badge key={tag} variant={tagVariant[tag]}>{t(`tags.${tag}`)}</Badge>)}
      {paused ? <Badge variant="outline">{t('tags.paused')}</Badge> : (soon ?? m.comingSoon) && <Badge variant="outline">{t('tags.soon')}</Badge>}
    </span>
  );
}

/** Model picker: trigger card + dialog of model cards (cover art, description, tags, cost). */
export function ModelPicker({ kind, value, onChange, filter, className, autoContext }: { kind: MediaKind; value: string; onChange: (slug: string) => void; filter?: (m: ModelDef) => boolean; className?: string; autoContext?: () => AutoContext }) {
  const t = useTranslations('studio');
  const locale = useLocale();
  const [open, setOpen] = React.useState(false);
  const [q, setQ] = React.useState('');
  const catalog = useCatalog();
  /** off until the admin switches it on (live, from the database) */
  const isSoon = (m: ModelDef) => !!m.comingSoon || (catalog.data ? catalog.data.models[m.slug]?.enabled !== true : !m.enabled);
  const list = allModels.filter((m) => m.kind === kind && !m.utility && !modelHidden(catalog.data, m) && (!filter || filter(m))).sort((a, b) => Number(isSoon(a)) - Number(isSoon(b)) || a.order - b.order);
  const current = allModels.find((m) => m.slug === value);
  const { data: me } = useMe();
  const openModal = useUi((st) => st.openModal);
  /** the costliest models are paid-only (config/plan-models.ts); the server refuses them for Free as well */
  const isLocked = (m: ModelDef) => !!me && !modelOpenFor(me.plan?.id, m.slug);
  const showUpgrade = (m: ModelDef) => { setOpen(false); openModal('upgrade', { reason: 'model_locked', values: { model: m.name } }); };
  const currentLocked = current ? isLocked(current) : false;
  const shown = list.filter((m) => !q || m.name.toLowerCase().includes(q.toLowerCase()) || l10n(m.description, locale).toLowerCase().includes(q.toLowerCase()));
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={cn('flex w-full items-center gap-3 rounded-md bg-surface-2 p-2 text-start hover:bg-surface-3', className)} data-testid="model-picker">
        <GenArt seed={current?.seed ?? 'x'} className="size-11 shrink-0" />
        <span className="min-w-0 flex-1">
          <span className="block t-caption text-text-muted">{t('model')}</span>
          <span className="block truncate t-label text-text">{current?.name ?? t('chooseModel')}</span>
        </span>
        <ChevronDown className="size-4 text-text-muted" />
      </button>
      {currentLocked && current ? (
        <div className="flex flex-wrap items-center gap-2 rounded-md border border-line bg-surface-1 p-2.5 t-caption text-text-muted" role="status" data-testid="model-locked-note">
          <Lock className="size-3.5 shrink-0" />
          <span className="min-w-0 flex-1">{t('lockedNote', { model: current.name })}</span>
          <button type="button" onClick={() => showUpgrade(current)} className="min-h-11 rounded-md px-2 t-label text-ember-ink hover:bg-surface-2">{t('lockedUpgrade')}</button>
          <button type="button" onClick={() => setOpen(true)} className="min-h-11 rounded-md px-2 t-label text-text hover:bg-surface-2">{t('lockedOther')}</button>
        </div>
      ) : null}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle>{t('chooseModel')}</DialogTitle>
            <div className="relative mt-2">
              <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-text-muted" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('searchModels')} className="h-10 w-full rounded-md border border-line bg-surface-2 ps-9 pe-3 t-body outline-none focus:border-ultra" />
            </div>
            {autoContext && (kind === 'image' || kind === 'video') && (
              <AutoPickPanel kind={kind} context={autoContext} onUse={(slug) => { onChange(slug); setOpen(false); }} />
            )}
          </DialogHeader>
          <DialogBody>
            <div className="grid gap-3 sm:grid-cols-2">
              {shown.map((m) => {
                const base = catalog.data?.table.modelBase[m.slug] ?? modelBase[m.slug];
                const selected = m.slug === value;
                const soon = isSoon(m);
                const locked = !soon && isLocked(m);
                return (
                  <button
                    key={m.slug}
                    type="button"
                    disabled={soon}
                    aria-describedby={locked ? `lock-${m.slug}` : undefined}
                    onClick={() => (locked ? showUpgrade(m) : (onChange(m.slug), setOpen(false)))}
                    className={cn('group relative flex gap-3 rounded-md border p-2.5 text-start transition-colors disabled:cursor-not-allowed disabled:opacity-55', selected ? 'border-text bg-surface-2' : 'border-line hover:bg-surface-2')}
                    data-testid={`model-option-${m.slug}`}
                  >
                    <GenArt seed={m.seed} className="aspect-square w-20 shrink-0" />
                    <span className="flex min-w-0 flex-1 flex-col gap-1">
                      <span className="flex flex-wrap items-center gap-2 t-label text-text">
                        {m.name}{selected && <Check className="size-4" />}
                        {locked ? (
                          <span id={`lock-${m.slug}`} className="inline-flex items-center gap-1 rounded-pill border border-line bg-surface-2 px-2 py-0.5 text-[11px] font-semibold text-text-muted" data-testid={`model-lock-${m.slug}`}>
                            <Lock className="size-3" aria-hidden />{t('fromBasic')}
                          </span>
                        ) : null}
                      </span>
                      <span className="line-clamp-2 t-caption text-text-muted">{l10n(m.description, locale)}</span>
                      <span className="mt-auto flex items-center justify-between gap-2">
                        <ModelTags m={m} soon={soon} paused={catalog.data?.models[m.slug]?.paused} />
                        {base ? <Credits value={`${base.perUnit}/${t(`units.${base.unit}`)}`} className="text-[12px] text-ember-ink" /> : null}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </DialogBody>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Small ratio glyph */
function RatioGlyph({ ratio }: { ratio: string }) {
  if (ratio === 'auto') return <span className="inline-block size-3 rounded-[3px] border border-dashed border-current" />;
  const [a, b] = ratio.split(':').map(Number);
  const max = 14;
  const w = a >= b ? max : Math.round((max * a) / b);
  const h = b >= a ? max : Math.round((max * b) / a);
  return <span className="inline-block rounded-[2px] border-[1.5px] border-current" style={{ width: w, height: h }} />;
}

export function AspectRatioPicker({ value, onChange, options }: { value: string; onChange: (v: string) => void; options: string[] }) {
  const t = useTranslations('studio');
  return (
    <div role="radiogroup" aria-label={t('aspectRatio')} className="grid grid-cols-5 gap-1.5" data-testid="aspect-picker">
      {options.map((r) => (
        <button
          key={r}
          type="button"
          role="radio"
          aria-checked={value === r}
          onClick={() => onChange(r)}
          className={cn('flex h-14 flex-col items-center justify-center gap-1.5 rounded-sm t-caption transition-colors', value === r ? 'bg-surface-3 text-text ring-1 ring-text/40' : 'text-text-muted hover:bg-surface-3 hover:text-text')}
        >
          <RatioGlyph ratio={r} />
          {r === 'auto' ? t('auto') : <span dir="ltr">{r}</span>}
        </button>
      ))}
    </div>
  );
}

/** Generic chip options (resolution, duration, count…). Locked options show a lock and call onLocked. */
export function OptionChips<T extends string | number>({ value, onChange, options, ariaLabel, locked = [], onLocked, format }: {
  value: T; onChange: (v: T) => void; options: T[]; ariaLabel: string; locked?: T[]; onLocked?: (v: T) => void; format?: (v: T) => React.ReactNode;
}) {
  return (
    <Segmented
      value={value}
      ariaLabel={ariaLabel}
      onChange={(v) => (locked.includes(v) ? onLocked?.(v) : onChange(v))}
      className="flex w-full [&>button]:flex-1"
      options={options.map((o) => ({ value: o, label: <span dir="ltr" className={cn('inline-flex items-center gap-1', locked.includes(o) && 'opacity-60')}>{format ? format(o) : String(o)}{locked.includes(o) ? <Lock className="size-3" /> : null}</span> }))}
    />
  );
}
