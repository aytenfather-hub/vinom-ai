'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { Check, UserRound, X } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/menu';
import { DemoTag } from '@/components/ui/badge';
import { GenArt } from '@/components/media/gen-art';
import { pickImage } from '@/lib/samples';
import { cn } from '@/lib/utils';
import { PRESENTERS } from './types';

export const presenterById = (id: string | null | undefined) => PRESENTERS.find((p) => p.id === id);
/** Reference image handed to the generator for a presenter (demo asset). */
export const presenterRef = (id: string) => pickImage('4:5', id).file;

export function PresenterArt({ id, name, className }: { id: string; name: string; className?: string }) {
  return (
    <GenArt seed={id} className={cn('grid place-items-center', className)} label={name}>
      <span className="relative grid size-[46%] place-items-center rounded-full bg-scrim text-bone backdrop-blur-sm">
        <span className="text-[clamp(14px,2.2vw,22px)] font-bold">{name.charAt(0)}</span>
      </span>
    </GenArt>
  );
}

/** AVATAR slot: pick one of the generated demo presenters. */
export function AvatarSlot({ value, onChange, className }: { value: string | null; onChange: (v: string | null) => void; className?: string }) {
  const t = useTranslations('mstudio');
  const [open, setOpen] = React.useState(false);
  const cur = presenterById(value);
  return (
    <div className={cn('relative', className)}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button type="button" data-testid="avatar-slot" aria-label={t('editor.avatar')}
            className={cn('relative flex aspect-[4/5] w-full flex-col items-center justify-center gap-1.5 overflow-hidden rounded-md t-caption', cur ? 'bg-surface-3' : 'border border-dashed border-line text-text-muted hover:bg-surface-3 hover:text-text')}>
            {cur ? (
              <>
                <PresenterArt id={cur.id} name={cur.name} className="absolute inset-0 rounded-none" />
                <span className="absolute inset-x-1.5 bottom-1.5 truncate rounded-[6px] bg-scrim px-1.5 py-0.5 text-[11px] font-semibold text-bone">{cur.name}</span>
              </>
            ) : (<><UserRound className="size-5" />{t('editor.avatar')}</>)}
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-[min(92vw,340px)] p-3" align="end">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="t-label">{t('editor.choosePresenter')}</span>
            <DemoTag label={t('demo')} />
          </div>
          <div className="grid grid-cols-3 gap-2">
            {PRESENTERS.map((p) => (
              <button key={p.id} type="button" onClick={() => { onChange(p.id); setOpen(false); }} data-testid={`presenter-${p.id}`}
                className={cn('group relative overflow-hidden rounded-sm text-start ring-offset-2 ring-offset-surface-1', value === p.id && 'ring-2 ring-text')}>
                <PresenterArt id={p.id} name={p.name} className="aspect-[4/5] rounded-none" />
                <span className="block px-1 pt-1 t-label text-text">{p.name}</span>
                <span className="block px-1 pb-1 t-caption text-text-muted">{t(`presenterStyles.${p.style}`)}</span>
                {value === p.id && <Check className="absolute end-1 top-1 size-4 rounded-full bg-text p-0.5 text-ink" />}
              </button>
            ))}
          </div>
          <p className="mt-2 t-caption text-text-muted">{t('editor.presenterNote')}</p>
        </PopoverContent>
      </Popover>
      {cur && (
        <button type="button" onClick={() => onChange(null)} className="absolute end-1.5 top-1.5 grid size-6 place-items-center rounded-full bg-scrim text-bone" aria-label={t('editor.removeAvatar')}>
          <X className="size-3.5" />
        </button>
      )}
    </div>
  );
}
