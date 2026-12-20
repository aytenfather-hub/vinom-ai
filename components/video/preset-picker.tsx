'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Check, Search, Sparkles, X } from 'lucide-react';
import { Dialog, DialogBody, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { GenArt } from '@/components/media/gen-art';
import { MediaTile } from '@/components/media/media-tile';
import { presetCategories, presets, type PresetCategory, type PresetDef } from '@/lib/catalog/presets';
import { getModel } from '@/lib/catalog/models';
import { pickVideo } from '@/lib/samples';
import { cn, l10n } from '@/lib/utils';

import { useSessionState } from '@/lib/use-session-state';
export const videoPresets: PresetDef[] = presets.filter((p) => p.kind === 'video');
const presetModels = [...new Set(videoPresets.flatMap((p) => p.models))];
const PAGE = 48;

/** Selected preset card (sample video preview) + "Change" → preset gallery. */
export function PresetCard({ value, onChange }: { value: string | null; onChange: (id: string | null, model?: string) => void }) {
  const t = useTranslations('video');
  const locale = useLocale();
  const [open, setOpen] = React.useState(false);
  const p = value ? videoPresets.find((x) => x.id === value) : undefined;
  const sample = pickVideo('16:9', p?.id ?? 'general-motion');
  const cat = p ? presetCategories.find((c) => c.id === p.category) : undefined;
  return (
    <>
      <div className="relative overflow-hidden rounded-md bg-surface-3" data-testid="preset-card">
        <MediaTile kind="video" src={sample.file} poster={sample.poster} width={16} height={9} rounded={false} className="[&>span]:hidden" />
        <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_top,color-mix(in_oklab,var(--ink)_85%,transparent),transparent_60%)]" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-2.5">
          <div className="min-w-0">
            <span className="block t-caption text-bone/80">{cat ? l10n(cat.name, locale) : t('preset.label')}</span>
            <span className="block truncate t-label text-bone" data-testid="preset-name">{p ? l10n(p.name, locale) : t('preset.general')}</span>
          </div>
          <div className="pointer-events-auto flex shrink-0 items-center gap-1">
            {p ? (
              <button type="button" onClick={() => onChange(null)} className="grid size-9 place-items-center rounded-md bg-scrim text-bone backdrop-blur hover:brightness-125" aria-label={t('preset.clear')}>
                <X className="size-4" />
              </button>
            ) : null}
            <button type="button" onClick={() => setOpen(true)} className="inline-flex h-9 items-center gap-1.5 rounded-md bg-scrim px-3 t-label text-bone backdrop-blur hover:brightness-125" data-testid="preset-change">
              <Sparkles className="size-4" />{t('preset.change')}
            </button>
          </div>
        </div>
      </div>
      {open ? <PresetGallery open={open} onOpenChange={setOpen} value={value} onPick={(id, model) => { onChange(id, model); setOpen(false); }} /> : null}
    </>
  );
}

function PresetGallery({ open, onOpenChange, value, onPick }: { open: boolean; onOpenChange: (v: boolean) => void; value: string | null; onPick: (id: string | null, model?: string) => void }) {
  const t = useTranslations('video');
  const locale = useLocale();
  const [model, setModel] = useSessionState<string>('model', 'all');
  const [cat, setCat] = useSessionState<PresetCategory | 'all'>('cat', 'all');
  const [q, setQ] = React.useState('');
  const [limit, setLimit] = React.useState(PAGE);
  React.useEffect(() => setLimit(PAGE), [model, cat, q]);
  const cats = presetCategories.filter((c) => videoPresets.some((p) => p.category === c.id));
  const needle = q.trim().toLowerCase();
  const shown = videoPresets
    .filter((p) => (model === 'all' || p.models.includes(model)) && (cat === 'all' || p.category === cat))
    .filter((p) => !needle || p.name.en.toLowerCase().includes(needle) || p.name.ar.includes(needle) || l10n(p.description, locale).toLowerCase().includes(needle))
    .sort((a, b) => b.popularity - a.popularity);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="xl" className="sm:h-[86dvh]">
        <DialogHeader className="gap-3">
          <DialogTitle>{t('preset.galleryTitle')}</DialogTitle>
          <Tabs
            value={model}
            onChange={setModel}
            size="sm"
            items={[{ value: 'all', label: t('preset.allModels') }, ...presetModels.map((m) => ({ value: m, label: getModel(m)?.name ?? m }))]}
          />
          <div className="flex flex-col gap-2 md:flex-row md:items-center">
            <div className="relative md:w-64">
              <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-text-muted" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('preset.search')} aria-label={t('preset.search')} className="h-10 w-full rounded-md border border-line bg-surface-2 ps-9 pe-3 t-body outline-none focus:border-ultra" data-testid="preset-search" />
            </div>
            <div className="no-scrollbar flex min-w-0 gap-1 overflow-x-auto" role="group" aria-label={t('preset.categories')}>
              {[{ id: 'all' as const, label: t('preset.allCategories') }, ...cats.map((c) => ({ id: c.id, label: l10n(c.name, locale) }))].map((c) => (
                <button key={c.id} type="button" onClick={() => setCat(c.id)} aria-pressed={cat === c.id} className={cn('h-10 shrink-0 rounded-sm px-3 t-label', cat === c.id ? 'bg-surface-3 text-text' : 'text-text-muted hover:bg-surface-2 hover:text-text')}>
                  {c.label}
                </button>
              ))}
            </div>
          </div>
        </DialogHeader>
        <DialogBody>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {!needle && cat === 'all' ? (
              <button type="button" onClick={() => onPick(null)} className="group text-start" data-testid="preset-option-none">
                <span className={cn('grid aspect-[3/4] w-full place-items-center rounded-md border border-dashed border-line text-text-muted group-hover:bg-surface-2', !value && 'ring-2 ring-text')}>
                  <Sparkles className="size-6" />
                </span>
                <span className="mt-1.5 block truncate t-label text-text">{t('preset.general')}</span>
                <span className="block truncate t-caption text-text-muted">{t('preset.generalBody')}</span>
              </button>
            ) : null}
            {shown.slice(0, limit).map((p) => (
              <button key={p.id} type="button" onClick={() => onPick(p.id, model === 'all' ? undefined : model)} className="group text-start" data-testid={`preset-option-${p.id}`}>
                <GenArt seed={p.seed} className={cn('aspect-[3/4] w-full transition-transform duration-150 group-hover:scale-[1.02]', value === p.id && 'ring-2 ring-text')}>
                  <span className="absolute inset-x-1.5 top-1.5 flex items-start justify-between gap-1">
                    {p.isNew ? <Badge variant="new">{t('preset.new')}</Badge> : <span />}
                    {value === p.id ? <span className="grid size-6 place-items-center rounded-full bg-text text-ink"><Check className="size-3.5" /></span> : null}
                  </span>
                </GenArt>
                <span className="mt-1.5 block truncate t-label text-text">{l10n(p.name, locale)}</span>
                <span className="block truncate t-caption text-text-muted">{l10n(p.description, locale)}</span>
              </button>
            ))}
          </div>
          {shown.length === 0 ? <p className="py-12 text-center t-body text-text-muted">{t('preset.empty')}</p> : null}
          {shown.length > limit ? (
            <div className="mt-5 flex justify-center">
              <Button variant="outline" onClick={() => setLimit((n) => n + PAGE)}>{t('preset.showMore', { n: shown.length - limit })}</Button>
            </div>
          ) : null}
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
