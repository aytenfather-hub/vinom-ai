'use client';
/**
 * film.director_panel · the film's look in the person's words (genre, era, camera, lens, focal length, aperture,
 * light, mood). Each choice becomes fixed English words for the video model (lib/film-director.ts): no AI call,
 * no credits. A shot can override lens, focal length, aperture, light and mood.
 */
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { Clapperboard, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/menu';
import { cn } from '@/lib/utils';
import {
  APERTURES, BODIES, ERAS, FOCALS, GENRES, LENSES, LIGHTS, MOODS, cleanDirector, directorCount, directorPhrase,
  type FilmDirector, type ShotDirector,
} from '@/lib/film-director';
import { SHOT_TYPES, type ShotType } from './types';

type Key = keyof FilmDirector;
const LISTS: Record<Key, readonly (string | number)[]> = { genre: GENRES, era: ERAS, body: BODIES, lens: LENSES, focal: FOCALS, aperture: APERTURES, light: LIGHTS, mood: MOODS };

function Chips<T extends string | number>({ label, list, value, onChange, format, testId }: {
  label: string; list: readonly T[]; value: T | null | undefined; onChange: (v: T | null) => void; format: (v: T) => string; testId?: string;
}) {
  const t = useTranslations('film');
  return (
    <fieldset className="space-y-1.5" data-testid={testId}>
      <legend className="t-label text-text-muted">{label}</legend>
      <div className="flex flex-wrap gap-1.5">
        <button type="button" aria-pressed={value == null} onClick={() => onChange(null)}
          className={cn('h-9 rounded-sm border px-2.5 t-caption', value == null ? 'border-text/50 bg-surface-3 text-text' : 'border-line text-text-muted hover:bg-surface-3 hover:text-text')}>
          {t('director.auto')}
        </button>
        {list.map((v) => (
          <button key={String(v)} type="button" aria-pressed={value === v} onClick={() => onChange(value === v ? null : v)}
            className={cn('h-9 rounded-sm border px-2.5 t-caption', value === v ? 'border-text/50 bg-surface-3 text-text' : 'border-line text-text-muted hover:bg-surface-3 hover:text-text')}>
            {format(v)}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function useFormat() {
  const t = useTranslations('film');
  return (k: Key) => (v: string | number) => (k === 'focal' ? `${v}mm` : k === 'aperture' ? String(v).replace('f', 'f/') : t(`director.${k}.${v}`));
}

/** The film's look: a button in the top bar, the choices in a panel. */
export function DirectorPanel({ value, onChange }: { value: FilmDirector | null | undefined; onChange: (v: FilmDirector) => void }) {
  const t = useTranslations('film');
  const fmt = useFormat();
  const d = cleanDirector(value);
  const n = directorCount(d);
  const set = (k: Key, v: string | number | null) => onChange({ ...d, [k]: v });
  const keys: Key[] = ['genre', 'era', 'body', 'lens', 'focal', 'aperture', 'light', 'mood'];
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm" data-testid="director-panel"><Clapperboard />{t('director.title')}{n > 0 && <span className="rounded-full bg-surface-3 px-1.5 font-mono text-[11px]">{n}</span>}</Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="max-h-[min(80dvh,640px)] w-[min(94vw,440px)] space-y-4 overflow-y-auto">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="t-label">{t('director.title')}</h2>
            <p className="t-caption text-text-muted">{t('director.intro')}</p>
          </div>
          {n > 0 && <Button variant="ghost" size="sm" onClick={() => onChange({})}><RotateCcw />{t('director.reset')}</Button>}
        </div>
        {keys.map((k) => (
          <Chips key={k} label={t(`director.${k}Label`)} list={LISTS[k]} value={d[k] as string | number | null} onChange={(v) => set(k, v)} format={fmt(k)} testId={`director-${k}`} />
        ))}
        <div className="rounded-sm bg-surface-2 p-2.5">
          <div className="mb-1 t-caption text-text-muted">{t('director.sent')}</div>
          <p className="t-caption text-text" dir="ltr" data-testid="director-phrase">{directorPhrase(d) || t('director.nothing')}</p>
          <p className="mt-1 t-caption text-text-muted">{t('director.free')}</p>
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** A shot's own look (on top of the film's) and its framing. Folded until opened. */
export function ShotLook({ value, shotType, onChange, onShotType }: {
  value: ShotDirector | null | undefined; shotType: ShotType | null | undefined; onChange: (v: ShotDirector) => void; onShotType: (v: ShotType | null) => void;
}) {
  const t = useTranslations('film');
  const fmt = useFormat();
  const d = cleanDirector(value);
  const keys: (keyof ShotDirector)[] = ['lens', 'focal', 'aperture', 'light', 'mood'];
  const n = keys.filter((k) => d[k] != null).length + (shotType ? 1 : 0);
  return (
    <details className="group rounded-md bg-surface-2 p-3" data-testid="shot-look">
      <summary className="flex min-h-[32px] cursor-pointer list-none items-center justify-between gap-2 t-label text-text-muted">
        <span>{t('director.shotTitle')}{n > 0 && <span className="ms-1.5 rounded-full bg-surface-3 px-1.5 font-mono text-[11px] text-text">{n}</span>}</span>
        <span className="t-caption group-open:hidden">{t('director.open')}</span>
      </summary>
      <div className="mt-3 space-y-3">
        <p className="t-caption text-text-muted">{t('director.shotBody')}</p>
        <Chips label={t('director.shotTypeLabel')} list={SHOT_TYPES} value={shotType ?? null} onChange={onShotType} format={(v) => t(`shotType.${v}`)} testId="shot-type" />
        {keys.map((k) => (
          <Chips key={k} label={t(`director.${k}Label`)} list={LISTS[k]} value={d[k] as string | number | null} onChange={(v) => onChange({ ...pick(d), [k]: v })} format={fmt(k)} />
        ))}
      </div>
    </details>
  );
}
const pick = (d: FilmDirector): ShotDirector => ({ lens: d.lens, focal: d.focal, aperture: d.aperture, light: d.light, mood: d.mood });
