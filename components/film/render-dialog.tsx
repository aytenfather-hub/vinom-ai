'use client';
import * as React from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import type { FilmJoinChoice } from './types';
import { AlertTriangle, AudioLines, CheckCircle2, Clapperboard, Clock, Download, Loader2, PenLine, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Progress, Switch } from '@/components/ui/controls';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ApiClientError } from '@/lib/api/client';
import { useFilmRender, type FilmRender } from './api';
import type { FilmProject } from './types';

/** Error codes from /api/film/projects/[id]/render → a message for the customer (detail = which shots, seconds…). */
const KNOWN = ['shots_not_ready', 'no_shots', 'film_too_long', 'render_busy', 'rate_limited', 'shot_black', 'shot_unreadable', 'shot_missing',
  'check_failed', 'too_large', 'storage_failed', 'server_restart', 'compose_failed', 'not_found', 'unauthorized', 'offline', 'coming_soon',
  // film.audio
  'audio_not_ready', 'narration_too_long', 'music_unreadable', 'line_unreadable', 'mix_failed'] as const;
type Known = (typeof KNOWN)[number];
const known = (c: string | null | undefined): Known => ((KNOWN as readonly string[]).includes(c ?? '') ? (c as Known) : 'compose_failed');

/**
 * film.edit — «اجمع الفيلم»: the server joins every finished shot into one MP4 with a title and an end card written by
 * our code, checks it, and keeps it in the library. Free: no credits, so a failure never costs anything.
 */
export function FilmRenderDialog({ open, onOpenChange, project, name, onRename, onSound, join, onJoin }: {
  open: boolean; onOpenChange: (v: boolean) => void; project: FilmProject;
  /** the film's name as the page shows it now, and a way to change it (so the title and the name stay one) */
  name?: string; onRename?: (n: string) => void;
  /** film.audio: open the sound window */
  onSound?: () => void;
  /** the choices saved with the film, and a way to save a change (so they are the same next time, on any device) */
  join?: FilmJoinChoice; onJoin?: (j: FilmJoinChoice) => void;
}) {
  const filmName = name ?? project.name;
  const t = useTranslations('film.render');
  const locale = useLocale() === 'ar' ? 'ar' : 'en';
  const { state, start } = useFilmRender(project.id, open);
  const endDefault = locale === 'ar' ? 'النهاية' : 'The End';
  const [title, setTitle] = React.useState(join?.title ?? true);
  const [titleText, setTitleText] = React.useState(filmName);
  const [end, setEnd] = React.useState(join?.end ?? true);
  const [endText, setEndText] = React.useState(join?.endText || endDefault);
  const [fades, setFades] = React.useState(join?.fades ?? true);
  // on open: the film's saved choices (they may have changed on another device since this page loaded)
  React.useEffect(() => {
    if (!open) return;
    setTitle(join?.title ?? true); setEnd(join?.end ?? true); setEndText(join?.endText || endDefault); setFades(join?.fades ?? true);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const keep = (patch: Partial<FilmJoinChoice>) => {
    const words = (patch.endText ?? endText).trim();
    // the default words are not stored: they follow the page's language
    onJoin?.({ title, end, fades, ...patch, endText: words && words !== endDefault ? words : undefined });
  };
  const [startErr, setStartErr] = React.useState<{ code: Known; detail?: string } | null>(null);
  const [again, setAgain] = React.useState(false);
  // fresh state every time the window opens (the shots may have changed since)
  const refetch = state.refetch;
  React.useEffect(() => { if (open) { setStartErr(null); setAgain(false); setTitleText(filmName); void refetch(); } }, [open, refetch]); // eslint-disable-line react-hooks/exhaustive-deps

  // a load error the customer cannot fix by retrying gets its own message (never «try again»)
  const e = state.error;
  const loadErr: Known | null = !e ? null
    : e instanceof ApiClientError ? (e.status === 401 ? 'unauthorized' : e.code === 'coming_soon' ? 'coming_soon' : e.code === 'not_found' ? 'not_found' : null)
    : typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : null;
  const r: FilmRender | null = state.data?.render ?? null;
  const ready = state.data?.ready;
  const running = r?.status === 'queued' || r?.status === 'composing';
  // shot lists come as "1.2,2.1": shown with the reader's own comma
  const list = (d?: string | null) => (d ?? '').split(',').map((x) => x.trim()).filter(Boolean).join(locale === 'ar' ? '، ' : ', ');
  const snd = ready?.audio ?? null;
  const blocked = !ready || ready.shots === 0 || ready.missing.length > 0 || ready.seconds > ready.limit || (snd?.pending.length ?? 0) > 0;
  // the title differs from the film's name: offer to make them one (the name changes only when the customer says so)
  const newName = titleText.trim().slice(0, 80);
  const nameDiffers = title && !!onRename && !!newName && newName !== filmName.trim();
  const note = (n: string) => {
    const [k, d] = n.split(':');
    const keys = ['title_skipped', 'end_skipped', 'music_failed', 'lines_unmade', 'subtitles_skipped', 'music_looped', 'sfx_unmade', 'loudness_one_pass'];
    return keys.includes(k) ? t(`notes.${k}`, { detail: list(d) }) : null;
  };

  const go = async () => {
    setStartErr(null);
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return setStartErr({ code: 'offline' });
    try {
      keep({});
      await start.mutateAsync({ title, titleText: titleText.trim() || filmName, end, endText: endText.trim() || undefined, fades, locale });
      setAgain(false);
    } catch (e) {
      if (e instanceof ApiClientError) setStartErr({ code: e.status === 401 ? 'unauthorized' : known(e.code), detail: e.message !== e.code ? e.message : undefined });
      else setStartErr({ code: 'offline' });
    }
  };
  const msg = (code: Known, detail?: string | null) => t(`errors.${code}`, { detail: code === 'shots_not_ready' || code === 'audio_not_ready' ? list((detail ?? '').replace('music', t('sound.music')).replace(/sfx (\d+\.\d+)/g, (_, n: string) => t('sound.sfxShot', { n }))) : detail ?? '', limit: ready?.limit ?? 60 });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg" data-testid="film-render-dialog">
        <DialogHeader>
          <DialogTitle>{t('title')}</DialogTitle>
          <DialogDescription>{t('body')}</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          {state.isLoading ? (
            <div className="h-40 animate-pulse rounded-md bg-surface-2" aria-busy="true" aria-label={t('loading')} />
          ) : state.isError && loadErr === 'coming_soon' ? (
            <div role="status" className="flex items-start gap-3 rounded-md border border-line bg-surface-2 p-4" data-testid="film-render-soon">
              <Clock className="mt-0.5 size-5 shrink-0 text-text-muted" aria-hidden />
              <div className="space-y-1"><p className="t-label">{t('soon.title')}</p><p className="t-caption text-text-muted">{t('soon.body')}</p></div>
            </div>
          ) : state.isError && loadErr ? (
            <div role="alert" className="rounded-md border border-danger/40 bg-danger/10 p-3 t-caption" data-testid="film-render-load-error">{msg(loadErr)}</div>
          ) : state.isError ? (
            <div role="alert" className="flex items-center justify-between gap-3 rounded-md border border-danger/40 bg-danger/10 p-3 t-caption" data-testid="film-render-load-error">
              <span>{t('loadError')}</span>
              <Button size="sm" variant="secondary" onClick={() => state.refetch()}><RotateCcw />{t('retry')}</Button>
            </div>
          ) : running && r ? (
            <div className="space-y-3 rounded-md bg-surface-2 p-4" aria-live="polite" data-testid="film-render-progress">
              <div className="flex items-center justify-between t-label">
                <span className="inline-flex items-center gap-2"><Loader2 className="size-4 animate-spin" />{t(`stage.${r.stage && ['waiting', 'prepare', 'join', 'mix', 'check', 'store'].includes(r.stage) ? r.stage : 'waiting'}`)}</span>
                <span className="font-mono" dir="ltr">{r.progress}%</span>
              </div>
              <Progress value={r.progress} aria-label={t('progress')} />
              <p className="t-caption text-text-muted">{t('background')}</p>
            </div>
          ) : r?.status === 'done' && !again ? (
            <div className="space-y-3" data-testid="film-render-done">
              {r.url ? (
                // eslint-disable-next-line jsx-a11y/media-has-caption
                <video src={r.url} controls playsInline preload="metadata" className="max-h-[52vh] w-full rounded-md bg-black" data-testid="film-render-video" />
              ) : <p className="t-caption text-text-muted">{t('fileGone')}</p>}
              <p className="inline-flex items-center gap-2 t-caption text-text-muted">
                <CheckCircle2 className="size-4 text-success" />
                <span>{t('done', { s: Math.round(r.durationSec ?? 0) })}</span>
                {r.width && r.height ? <span className="font-mono" dir="ltr">{r.width}×{r.height}</span> : null}
              </p>
              {r.checks?.music || r.checks?.lines ? (
                <p className="inline-flex items-center gap-2 t-caption text-text-muted" data-testid="film-render-sound-done">
                  <AudioLines className="size-4" />{t('sound.done', { music: r.checks.music ? 1 : 0, n: r.checks.lines ?? 0 })}{r.checks.sfx ? ` · ${t('sound.sfx', { n: r.checks.sfx })}` : ''}
                </p>
              ) : null}
              {(r.checks?.notes ?? []).map((n) => { const x = note(n); return x ? <p key={n} className="t-caption text-warning">{x}</p> : null; })}
            </div>
          ) : (
            <div className="space-y-4">
              {r?.status === 'failed' && !again && !startErr && (
                <div role="alert" className="flex items-start gap-2 rounded-md border border-danger/40 bg-danger/10 p-3 t-caption" data-testid="film-render-failed">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-danger" />
                  <div className="space-y-1"><p>{msg(known(r.error), r.detail)}</p><p className="text-text-muted">{t('noCharge')}</p></div>
                </div>
              )}
              {ready && (
                <div className="flex items-center gap-2 rounded-md bg-surface-2 p-3 t-label">
                  <Clapperboard className="size-4" />
                  <span>{t('summary', { n: ready.shots, s: ready.seconds })}</span>
                  <span className="ms-auto rounded-full bg-success/15 px-2 py-0.5 t-caption text-success">{t('free')}</span>
                </div>
              )}
              {onSound && ready && (
                <div className="flex flex-wrap items-center gap-2 rounded-md border border-line p-3 t-caption" data-testid="film-render-sound">
                  <AudioLines className="size-4" />
                  <span className="min-w-0 flex-1">{!snd || (snd.music === 'none' && snd.lines === 0 && snd.unmade.length === 0) ? t('sound.none') : t('sound.summary', { music: snd.music === 'ready' ? 1 : 0, n: snd.lines })}</span>
                  <Button size="sm" variant="ghost" onClick={onSound}>{t('sound.edit')}</Button>
                  {snd?.pending.length ? <p className="w-full text-warning">{msg('audio_not_ready', snd.pending.join(','))}</p> : null}
                  {snd?.music === 'failed' && <p className="w-full text-warning">{t('notes.music_failed')}</p>}
                  {snd?.unmade.length ? <p className="w-full text-warning">{t('notes.lines_unmade', { detail: list(snd.unmade.join(',')) })}</p> : null}
                  {snd?.sfx ? <p className="w-full text-text-muted" data-testid="film-render-sfx">{t('sound.sfx', { n: snd.sfx })}</p> : null}
                  {snd?.sfxUnmade?.length ? <p className="w-full text-warning">{t('notes.sfx_unmade', { detail: list(snd.sfxUnmade.join(',')) })}</p> : null}
                </div>
              )}
              {ready && ready.missing.length > 0 && <p className="t-caption text-warning" data-testid="film-render-missing">{msg('shots_not_ready', ready.missing.join(','))}</p>}
              {ready && ready.seconds > ready.limit && <p className="t-caption text-warning">{msg('film_too_long', String(ready.seconds))}</p>}
              {ready && ready.shots === 0 && <p className="t-caption text-warning">{msg('no_shots')}</p>}
              <fieldset className="space-y-3" disabled={blocked || start.isPending}>
                <Row id="fr-title" label={t('optTitle')} checked={title} onChange={(v) => { setTitle(v); keep({ title: v }); }}>
                  {title && <Input value={titleText} maxLength={60} onChange={(e) => setTitleText(e.target.value)} aria-label={t('titleText')} className="h-10" />}
                  {nameDiffers && (
                    <Button type="button" size="sm" variant="ghost" onClick={() => onRename?.(newName)} data-testid="film-render-rename">
                      <PenLine />{t('rename', { name: newName })}
                    </Button>
                  )}
                </Row>
                <Row id="fr-end" label={t('optEnd')} checked={end} onChange={(v) => { setEnd(v); keep({ end: v }); }}>
                  {end && <Input value={endText} maxLength={60} onChange={(e) => setEndText(e.target.value)} onBlur={() => keep({ endText: endText.trim() })} aria-label={t('endText')} className="h-10" />}
                </Row>
                <Row id="fr-fades" label={t('optFades')} hint={t('optFadesHint')} checked={fades} onChange={(v) => { setFades(v); keep({ fades: v }); }} />
              </fieldset>
              <p className="t-caption text-text-muted">{t('textNote')}</p>
              {startErr && (
                <div role="alert" className="flex items-start gap-2 rounded-md border border-danger/40 bg-danger/10 p-3 t-caption" data-testid="film-render-start-error">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-danger" />
                  <div className="space-y-1"><p>{msg(startErr.code, startErr.detail)}</p><p className="text-text-muted">{t('noCharge')}</p></div>
                </div>
              )}
            </div>
          )}
        </DialogBody>
        <DialogFooter>
          {r?.status === 'done' && !again && !running ? (
            <>
              <Button variant="ghost" onClick={() => setAgain(true)}><RotateCcw />{t('again')}</Button>
              <Button variant="secondary" asChild><Link href="/app/assets">{t('library')}</Link></Button>
              {r.url && <Button asChild><a href={`/api/film/projects/${project.id}/render?download=1`} download data-testid="film-render-download"><Download />{t('download')}</a></Button>}
            </>
          ) : running ? (
            <Button variant="secondary" onClick={() => onOpenChange(false)}>{t('close')}</Button>
          ) : (
            <>
              <Button variant="ghost" onClick={() => onOpenChange(false)}>{t('cancel')}</Button>
              <Button onClick={go} disabled={state.isLoading || state.isError || blocked || start.isPending} data-testid="film-render-start">
                {start.isPending ? <Loader2 className="animate-spin" /> : <Clapperboard />}{r?.status === 'failed' ? t('retry') : t('start')}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Row({ id, label, hint, checked, onChange, children }: { id: string; label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void; children?: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <div className="flex min-h-[44px] items-center justify-between gap-3">
        <label htmlFor={id} className="t-label">{label}{hint && <span className="block t-caption text-text-muted">{hint}</span>}</label>
        <Switch id={id} checked={checked} onCheckedChange={onChange} />
      </div>
      {children}
    </div>
  );
}
