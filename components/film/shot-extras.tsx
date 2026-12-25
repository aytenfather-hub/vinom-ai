'use client';
/**
 * Film Studio, phase 1 · small inspector and top-bar pieces:
 * - ChainControl (film.chain_frames): link this shot to the end of the one before, with its state in plain words
 * - RewriteShot (film.script_v2): a new version of this shot that fits its scene (free, 30 an hour)
 * - CastPicker (film.cast): up to three saved characters who are in the whole film
 */
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { AlertTriangle, Link2, Link2Off, Loader2, PenLine, UserRound, Users } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar } from '@/components/ui/avatar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/menu';
import { Link } from '@/i18n/navigation';
import { api, ApiClientError } from '@/lib/api/client';
import { cn } from '@/lib/utils';
import type { ChainState } from '@/lib/film-chain';
import type { Character } from '@/lib/types';
import type { CameraMove, ShotType } from './types';

export type ChainUi = ChainState | { kind: 'busy' } | { kind: 'error'; tries: number };

export function ChainControl({ on, first, state, onToggle, onRetry }: { on: boolean; first: boolean; state: ChainUi; onToggle: (v: boolean) => void; onRetry: () => void }) {
  const t = useTranslations('film');
  if (first) return null;
  const msg = !on ? t('chain.off')
    : state.kind === 'linked' ? t('chain.linked')
      : state.kind === 'waiting' ? (state.failed ? t('chain.prevFailed') : t('chain.waiting'))
        : state.kind === 'extract' || state.kind === 'busy' ? t('chain.taking')
          : state.kind === 'stale' ? t('chain.stale')
            : state.kind === 'error' ? t('chain.error')
              : t('chain.manual');
  return (
    <div className="rounded-md bg-surface-2 p-3" data-testid="chain-control">
      <label className="flex min-h-[36px] cursor-pointer items-center justify-between gap-3">
        <span className="inline-flex items-center gap-2 t-label">{on ? <Link2 className="size-4" /> : <Link2Off className="size-4 text-text-muted" />}{t('chain.title')}</span>
        <input type="checkbox" role="switch" checked={on} onChange={(e) => onToggle(e.target.checked)} className="size-5 accent-[var(--color-text)]" aria-describedby="chain-msg" data-testid="chain-toggle" />
      </label>
      <p id="chain-msg" className={cn('mt-1 flex items-start gap-1.5 t-caption', state.kind === 'error' || (state.kind === 'waiting' && state.failed) || state.kind === 'stale' ? 'text-warning' : 'text-text-muted')} aria-live="polite">
        {(state.kind === 'busy' || state.kind === 'extract') && on && <Loader2 className="mt-0.5 size-3.5 shrink-0 animate-spin" />}
        {(state.kind === 'error' || state.kind === 'stale') && on && <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />}
        <span>{msg}</span>
      </p>
      {on && (state.kind === 'error' || state.kind === 'stale') && (
        <div className="mt-2 flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={onRetry}>{state.kind === 'stale' ? t('chain.update') : t('chain.retry')}</Button>
          {state.kind === 'error' && <Button variant="ghost" size="sm" onClick={() => onToggle(false)}>{t('chain.without')}</Button>}
        </div>
      )}
    </div>
  );
}

export function RewriteShot({ projectId, shotId, onApply, beforeSave }: {
  projectId: string; shotId: string; onApply: (s: { prompt: string; camera: CameraMove[]; shotType: ShotType | null }) => () => void;
  /** the editor saves first, so the server sees the shot and its neighbours as they are now */
  beforeSave: () => Promise<unknown>;
}) {
  const t = useTranslations('film');
  const [note, setNote] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [open, setOpen] = React.useState(false);
  const run = async () => {
    setBusy(true);
    try {
      await beforeSave();
      const r = await api<{ shot: { prompt: string; camera: CameraMove[]; shotType: ShotType | null } }>(`/api/film/projects/${projectId}/rewrite-shot`, { body: { shotId, note: note.trim() || undefined } });
      const undo = onApply(r.shot);
      setOpen(false); setNote('');
      toast.success(t('rewrite.done'), { action: { label: t('rewrite.undo'), onClick: undo } });
    } catch (e) {
      const code = e instanceof ApiClientError ? e.code : '';
      toast.error(code === 'rate_limited' ? t('rewrite.limit') : code === 'shot_not_found' ? t('rewrite.notSaved') : t('rewrite.error'));
    } finally { setBusy(false); }
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild><Button variant="secondary" size="sm" data-testid="rewrite-shot"><PenLine />{t('rewrite.button')}</Button></PopoverTrigger>
      <PopoverContent align="end" className="w-[min(92vw,320px)] space-y-2">
        <p className="t-caption text-text-muted">{t('rewrite.body')}</p>
        <Input value={note} onChange={(e) => setNote(e.target.value.slice(0, 300))} placeholder={t('rewrite.notePh')} aria-label={t('rewrite.note')} onKeyDown={(e) => { if (e.key === 'Enter' && !busy) { e.preventDefault(); run(); } }} />
        <Button className="w-full" onClick={run} disabled={busy} data-testid="rewrite-go">{busy ? <Loader2 className="animate-spin" /> : <PenLine />}{busy ? t('rewrite.writing') : t('rewrite.go')}</Button>
        <p className="t-caption text-text-muted">{t('rewrite.free')}</p>
      </PopoverContent>
    </Popover>
  );
}

export const MAX_CAST = 3;

export function CastPicker({ chars, value, onChange }: { chars: Character[]; value: string[]; onChange: (ids: string[]) => void }) {
  const t = useTranslations('film');
  const picked = value.map((id) => chars.find((c) => c.id === id)).filter((c): c is Character => !!c);
  const toggle = (id: string) => {
    if (value.includes(id)) return onChange(value.filter((x) => x !== id));
    if (value.length >= MAX_CAST) return toast.info(t('cast.max', { n: MAX_CAST }));
    onChange([...value, id]);
  };
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm" data-testid="cast-picker">
          {picked.length ? <span className="flex -space-x-2 rtl:space-x-reverse">{picked.map((c) => <Avatar key={c.id} seed={c.id} name={c.name} src={c.coverUrl} size={20} />)}</span> : <Users />}
          {t('cast.title')}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(92vw,340px)] space-y-3">
        <div>
          <h2 className="t-label">{t('cast.title')}</h2>
          <p className="t-caption text-text-muted">{t('cast.body', { n: MAX_CAST })}</p>
        </div>
        {chars.length === 0 ? (
          <div className="rounded-md bg-surface-2 p-3 t-caption text-text-muted">
            {t('cast.none')} <Link href="/app/characters" className="font-medium text-text underline underline-offset-2">{t('cast.create')}</Link>
          </div>
        ) : (
          <div className="grid gap-1.5">
            {chars.map((c) => (
              <button key={c.id} type="button" aria-pressed={value.includes(c.id)} onClick={() => toggle(c.id)} data-testid={`cast-${c.handle}`}
                className={cn('flex min-h-[48px] items-center gap-2.5 rounded-sm border px-2 text-start', value.includes(c.id) ? 'border-text/50 bg-surface-3' : 'border-line hover:bg-surface-3')}>
                <Avatar seed={c.id} name={c.name} src={c.coverUrl} size={32} />
                <span className="min-w-0 flex-1"><span className="block truncate t-label">{c.name}</span><span className="block truncate t-caption text-text-muted" dir="ltr">@{c.handle}</span></span>
                {value.includes(c.id) && <span className="font-mono text-[11px] text-text-muted">{value.indexOf(c.id) + 1}</span>}
              </button>
            ))}
            <Link href="/app/characters" className="inline-flex min-h-[36px] items-center gap-1.5 t-caption text-text-muted underline-offset-2 hover:text-text hover:underline"><UserRound className="size-3.5" />{t('cast.createMore')}</Link>
          </div>
        )}
        <p className="rounded-sm bg-surface-2 p-2.5 t-caption text-text-muted">{t('cast.how')}</p>
      </PopoverContent>
    </Popover>
  );
}
