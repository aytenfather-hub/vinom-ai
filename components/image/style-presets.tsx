'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Ban, LayoutGrid, Search, Check } from 'lucide-react';
import { Dialog, DialogBody, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { GenArt } from '@/components/media/gen-art';
import { Badge } from '@/components/ui/badge';
import { presetCategories, presets, type PresetCategory, type PresetDef } from '@/lib/catalog/presets';
import { cn, l10n } from '@/lib/utils';

import { useSessionState } from '@/lib/use-session-state';
/** Image styles = the "Visual styles" + "Lighting" preset families. */
export const imageStyles: PresetDef[] = presets.filter((p) => p.category === 'styles' || p.category === 'lighting');
const featured = imageStyles.filter((p) => p.id.endsWith('-base')).slice(0, 7);
const styleCats = presetCategories.filter((c) => c.id === 'styles' || c.id === 'lighting');

/** Style chips with GenArt thumbs + "More" → full style gallery dialog. */
export function StylePresets({ value, onChange }: { value: string | null; onChange: (id: string | null) => void }) {
  const t = useTranslations('image');
  const locale = useLocale();
  const [open, setOpen] = React.useState(false);
  const selected = value ? presets.find((p) => p.id === value) : undefined;
  const chips = selected && !featured.some((p) => p.id === selected.id) ? [selected, ...featured.slice(0, 6)] : featured;

  return (
    <>
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={t('style')} data-testid="style-presets">
        <Chip active={!value} onClick={() => onChange(null)} label={t('styleNone')}>
          <span className="grid size-7 place-items-center rounded-[6px] bg-surface-3 text-text-muted"><Ban className="size-3.5" /></span>
        </Chip>
        {chips.map((p) => (
          <Chip key={p.id} active={value === p.id} onClick={() => onChange(p.id)} label={l10n(p.name, locale)} testId={`style-${p.id}`}>
            <GenArt seed={p.seed} className="size-7 shrink-0 rounded-[6px]" rounded={false} />
          </Chip>
        ))}
        <button type="button" onClick={() => setOpen(true)} className="inline-flex h-10 items-center gap-1.5 rounded-sm px-2.5 t-label text-text-muted hover:bg-surface-3 hover:text-text" data-testid="styles-more">
          <LayoutGrid className="size-4" />{t('moreStyles')}
        </button>
      </div>
      <StyleGallery open={open} onOpenChange={setOpen} value={value} onPick={(id) => { onChange(id); setOpen(false); }} />
    </>
  );
}

function Chip({ active, onClick, label, children, testId }: { active: boolean; onClick: () => void; label: string; children: React.ReactNode; testId?: string }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      onClick={onClick}
      data-testid={testId}
      className={cn(
        'inline-flex h-10 max-w-full items-center gap-2 rounded-sm border ps-1.5 pe-2.5 t-label transition-colors',
        active ? 'border-transparent bg-surface-3 text-text ring-1 ring-text/40' : 'border-line text-text-muted hover:bg-surface-3 hover:text-text',
      )}
    >
      {children}
      <span className="truncate">{label}</span>
    </button>
  );
}

function StyleGallery({ open, onOpenChange, value, onPick }: { open: boolean; onOpenChange: (v: boolean) => void; value: string | null; onPick: (id: string | null) => void }) {
  const t = useTranslations('image');
  const locale = useLocale();
  const [cat, setCat] = useSessionState<PresetCategory | 'all'>('cat', 'all');
  const [q, setQ] = React.useState('');
  const shown = imageStyles.filter((p) => (cat === 'all' || p.category === cat) && (!q || l10n(p.name, locale).toLowerCase().includes(q.toLowerCase()) || p.name.en.toLowerCase().includes(q.toLowerCase())));
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>{t('allStyles')}</DialogTitle>
          <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-text-muted" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('searchStyles')} aria-label={t('searchStyles')} className="h-10 w-full rounded-md border border-line bg-surface-2 ps-9 pe-3 t-body outline-none focus:border-ultra" />
            </div>
            <div className="no-scrollbar flex gap-1 overflow-x-auto">
              {[{ id: 'all' as const, label: t('allCategories') }, ...styleCats.map((c) => ({ id: c.id, label: l10n(c.name, locale) }))].map((c) => (
                <button key={c.id} type="button" onClick={() => setCat(c.id)} aria-pressed={cat === c.id} className={cn('h-10 shrink-0 rounded-sm px-3 t-label', cat === c.id ? 'bg-surface-3 text-text' : 'text-text-muted hover:bg-surface-2 hover:text-text')}>
                  {c.label}
                </button>
              ))}
            </div>
          </div>
        </DialogHeader>
        <DialogBody>
          {shown.length === 0 ? <p className="py-10 text-center t-body text-text-muted">{t('noStyles')}</p> : (
            <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 md:grid-cols-5">
              {shown.map((p) => (
                <button key={p.id} type="button" onClick={() => onPick(p.id)} className="group text-start" data-testid={`style-option-${p.id}`}>
                  <GenArt seed={p.seed} className={cn('relative aspect-[4/5] w-full transition-transform group-hover:scale-[1.02]', value === p.id && 'ring-2 ring-text')}>
                    {value === p.id ? <span className="absolute end-1.5 top-1.5 grid size-6 place-items-center rounded-full bg-text text-ink"><Check className="size-3.5" /></span> : null}
                    {p.isNew ? <Badge variant="new" className="absolute start-1.5 top-1.5">{t('new')}</Badge> : null}
                  </GenArt>
                  <span className="mt-1 block truncate t-caption text-text">{l10n(p.name, locale)}</span>
                  <span className="block truncate t-caption text-text-muted">{l10n(p.description, locale)}</span>
                </button>
              ))}
            </div>
          )}
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
