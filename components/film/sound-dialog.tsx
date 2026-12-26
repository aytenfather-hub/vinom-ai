'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { AlertTriangle, AudioLines, CheckCircle2, Loader2, Mic, Music, Pause, Play, RotateCcw, Sparkles, Trash2, Volume2, Wand2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select, Segmented, Slider, Switch } from '@/components/ui/controls';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { api, ApiClientError } from '@/lib/api/client';
import { useCreateGeneration } from '@/lib/api/hooks';
import { useServerQuote, useServerQuoteSum } from '@/components/mstudio/api';
import { vinomVoices } from '@/components/audio/audio-data';
import {
  DEFAULT_VOICE, editSfx, filmLength, levelsOf, LINE_MAX_CHARS, lineFit, lineRequest, musicIdea, musicRequest, musicSeconds, NARRATION_MODELS, priceParams,
  SFX_TEXT_MAX, sfxRequest, sfxSeconds, soundErrorKey, speechSeconds, type FilmAudio, type FilmSfx, type GenRequest, type NarrationModel,
} from '@/lib/film-audio';
import type { FilmDirector } from '@/lib/film-director';
import type { Generation } from '@/lib/types';
import type { FilmJoinChoice, Scene } from './types';

type GenLite = Pick<Generation, 'id' | 'status' | 'outputs' | 'cost'>;
type Status = 'none' | 'pending' | 'ready' | 'failed';
const statusOf = (id: string | null | undefined, byId: Map<string, GenLite>): { s: Status; url?: string } => {
  if (!id) return { s: 'none' };
  const g = byId.get(id);
  if (!g) return { s: 'pending' }; // just started: not in the list yet
  if (g.status === 'succeeded' && g.outputs[0]?.url) return { s: 'ready', url: g.outputs[0].url };
  if (g.status === 'failed' || g.status === 'canceled') return { s: 'failed' };
  return { s: 'pending' };
};

/**
 * film.audio — «صوت الفيلم»: music for the whole film, a narrator line per scene, the levels and the words on screen.
 * Music and lines are ordinary paid generations (the server prices them with quote() and charges at once; a failed
 * one is refunded by itself). The price on every button is asked from the server with the very request it sends.
 * Joining the film with the sound is free (the render route).
 */
export function FilmSoundDialog({ open, onOpenChange, projectId, audio, onAudio, scenes, director, byId, join, sfxOn = false, beforeSave }: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  projectId: string;
  audio: FilmAudio | null;
  /** change the sound; `now` saves at once (after a generation started, so its id is never lost) */
  onAudio: (fn: (a: FilmAudio) => FilmAudio, now?: boolean) => void;
  scenes: Scene[];
  director?: FilmDirector | null;
  byId: Map<string, GenLite>;
  /** the title / end card choices saved with the film: the music is made as long as the whole joined film */
  join?: FilmJoinChoice;
  /** film.sfx for this account */
  sfxOn?: boolean;
  /** saves the film before the writer reads it on the server (the suggestions) */
  beforeSave?: () => Promise<unknown>;
}) {
  const t = useTranslations('film.sound');
  const locale = useLocale() === 'ar' ? 'ar' : 'en';
  const create = useCreateGeneration();
  const a = audio ?? {};
  const levels = levelsOf(a);

  // ------------------------------------------------------------------ the film's length (planned, per scene)
  const sceneSec = scenes.map((sc) => sc.shots.reduce((n, s) => n + s.duration, 0));
  const shotsSec = sceneSec.reduce((n, x) => n + x, 0);
  // the whole joined film: the title card and the end card are in it too, so the music covers them (no loop)
  const filmSec = filmLength(shotsSec, join);

  // ------------------------------------------------------------------ voice
  const voiceId = a.voice && vinomVoices.some((v) => v.id === a.voice) ? a.voice : DEFAULT_VOICE[locale];
  const voice = vinomVoices.find((v) => v.id === voiceId) ?? vinomVoices[0];
  const lang: 'ar' | 'en' = voice.lang === 'ar' ? 'ar' : 'en';
  const model: NarrationModel = a.voiceModel && (NARRATION_MODELS as readonly string[]).includes(a.voiceModel) ? a.voiceModel : 'eleven-v3';

  // ------------------------------------------------------------------ music
  const [musicPrompt, setMusicPrompt] = React.useState(a.music?.prompt ?? musicIdea(director));
  React.useEffect(() => { if (open) setMusicPrompt(a.music?.prompt ?? musicIdea(director)); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const musicReq = musicRequest(musicPrompt, filmSec, projectId);
  const musicQuote = useServerQuote(musicReq.tool, priceParams(musicReq), open && !!musicPrompt.trim() && filmSec > 0);
  const music = statusOf(a.music?.genId, byId);
  // music made for a shorter film (shots added, or made before the cards counted): it would start over at the end
  const musicShort = a.music?.genId && a.music.sec && music.s !== 'failed' && a.music.sec < musicSeconds(filmSec) - 0.5 ? a.music.sec : null;

  // ------------------------------------------------------------------ lines
  const lineOf = (sid: string) => a.lines?.[sid];
  const reqOf = (sid: string): GenRequest | null => {
    const text = lineOf(sid)?.text?.trim();
    return text ? lineRequest(text, voiceId, model, lang, projectId) : null;
  };
  const reqs = scenes.map((sc) => reqOf(sc.id));
  const lineQuotes = useServerQuoteSum('audio.tts', open ? reqs.filter((r): r is GenRequest => !!r).map(priceParams) : []);
  const priceOf = (r: GenRequest | null) => (r ? lineQuotes.byKey.get(JSON.stringify(priceParams(r))) : undefined);
  const todo = scenes.map((sc, i) => ({ sc, i, r: reqs[i], st: statusOf(lineOf(sc.id)?.genId, byId) }))
    .filter((x) => x.r && (x.st.s === 'none' || x.st.s === 'failed') && lineFit(speechSeconds(x.r.prompt, lang), sceneSec[x.i]) !== 'long');
  const todoTotal = todo.reduce((n, x) => n + (priceOf(x.r) ?? 0), 0);
  const [measured, setMeasured] = React.useState<Record<string, number>>({});

  // ------------------------------------------------------------------ sound effects (film.sfx): off until chosen
  const shotList = scenes.flatMap((sc, i) => sc.shots.map((s, j) => ({ shot: s, label: `${i + 1}.${j + 1}` })));
  const sfxOf = (id: string): FilmSfx | undefined => a.sfx?.[id];
  const sfxReqs = shotList.map((x) => { const it = sfxOf(x.shot.id); return it?.on ? sfxRequest(it, x.shot.duration, projectId) : null; });
  const sfxQuotes = useServerQuoteSum('audio.sfx', sfxOn && open ? sfxReqs.filter((r): r is GenRequest => !!r).map(priceParams) : []);
  const sfxPrice = (r: GenRequest | null) => (r ? sfxQuotes.byKey.get(JSON.stringify(priceParams(r))) : undefined);
  // what «ولّد المختار» would make: turned on, described, not made yet (or failed)
  const sfxTodo = shotList.map((x, k) => ({ ...x, r: sfxReqs[k], st: statusOf(sfxOf(x.shot.id)?.genId, byId) }))
    .filter((x) => x.r && (x.st.s === 'none' || x.st.s === 'failed'));
  const sfxTotal = sfxTodo.reduce((n, x) => n + (sfxPrice(x.r) ?? 0), 0);
  const setSfx = (id: string, fn: (old: FilmSfx | undefined) => FilmSfx, now?: boolean) =>
    onAudio((x) => ({ ...x, sfx: { ...(x.sfx ?? {}), [id]: fn(x.sfx?.[id]) } }), now);
  const [suggesting, setSuggesting] = React.useState(false);
  const suggest = async () => {
    setSuggesting(true);
    setErrs((m) => { const { suggest: _, ...rest } = m; return rest; });
    try {
      await beforeSave?.();
      // only the shots that have no sound written yet: the customer's own words are never replaced
      const empty = shotList.filter((x) => !sfxOf(x.shot.id)?.text?.trim()).map((x) => x.shot.id);
      if (!empty.length) return;
      const r = await api<{ items: { shotId: string; text: string; prompt: string }[] }>(`/api/film/projects/${projectId}/sfx-suggest`, { body: { locale, shotIds: empty } });
      onAudio((x) => {
        const next = { ...(x.sfx ?? {}) };
        for (const it of r.items) if (!next[it.shotId]?.text?.trim()) next[it.shotId] = { on: false, text: it.text.slice(0, SFX_TEXT_MAX), prompt: it.prompt, genId: null };
        return { ...x, sfx: next };
      }, true);
      toast.success(t('sfx.suggested', { n: r.items.length }));
    } catch (e) {
      const code = e instanceof ApiClientError ? e.code : '';
      fail('suggest', code === 'rate_limited' ? t('sfx.suggestLimit') : code === 'no_shots' ? t('sfx.noShots') : t('sfx.suggestError'));
    } finally { setSuggesting(false); }
  };

  // ------------------------------------------------------------------ starting a paid generation
  const [busy, setBusy] = React.useState<string | null>(null);
  // one message per place (the music, each scene): a new failure never wipes another place's message
  const [errs, setErrs] = React.useState<Record<string, string>>({});
  React.useEffect(() => { if (open) setErrs({}); }, [open]);
  const fail = (where: string, text: string) => {
    setErrs((m) => ({ ...m, [where]: text }));
    // also on screen wherever the person is looking: a failure is never silent
    toast.error(text, { id: `film-sound-${where}`, duration: 8000 });
  };
  const start = async (where: string, req: GenRequest): Promise<string | null | 'stop'> => {
    setErrs((m) => { const { [where]: _, ...rest } = m; return rest; });
    const online = typeof navigator === 'undefined' || navigator.onLine !== false;
    if (!online) { fail(where, t(`errors.${soundErrorKey(null, false)}`)); return 'stop'; }
    try {
      const g = await create.mutateAsync({ tool: req.tool, prompt: req.prompt, params: req.params, projectId });
      return g.id;
    } catch (e) {
      // the top-up / upgrade window opens by itself for these; the message stays here as well
      fail(where, t(`errors.${soundErrorKey(e instanceof ApiClientError ? { code: e.code, status: e.status } : null, online)}`));
      return 'stop';
    }
  };
  const makeMusic = async () => {
    const prompt = musicPrompt.trim();
    if (!prompt) return;
    setBusy('music');
    const id = await start('music', musicRequest(prompt, filmSec, projectId));
    if (id && id !== 'stop') onAudio((x) => ({ ...x, music: { prompt, genId: id, sec: musicSeconds(filmSec) } }), true);
    setBusy(null);
  };
  const makeLine = async (sid: string) => {
    const r = reqOf(sid);
    if (!r) return 'stop' as const;
    const id = await start(`line:${sid}`, r);
    if (id && id !== 'stop') onAudio((x) => ({ ...x, voice: voiceId, voiceModel: model, lines: { ...(x.lines ?? {}), [sid]: { text: r.prompt, genId: id } } }), true);
    return id;
  };
  const makeAll = async () => {
    setBusy('all');
    for (const x of todo) { if ((await makeLine(x.sc.id)) === 'stop') break; }
    setBusy(null);
  };
  const makeSfx = async (id: string, sec: number) => {
    const it = sfxOf(id);
    const r = it ? sfxRequest(it, sec, projectId) : null;
    if (!it || !r) return 'stop' as const;
    const gid = await start(`sfx:${id}`, r);
    if (gid && gid !== 'stop') setSfx(id, (o) => ({ ...(o ?? it), genId: gid }), true);
    return gid;
  };
  const makeAllSfx = async () => {
    setBusy('sfxAll');
    for (const x of sfxTodo) { if ((await makeSfx(x.shot.id, x.shot.duration)) === 'stop') break; }
    setBusy(null);
  };
  // a changed text no longer matches its voice: the old one stays in the library, the scene needs a new one
  const setText = (sid: string, text: string) => onAudio((x) => {
    const old = x.lines?.[sid];
    const keep = old?.genId && old.text === text.trim() ? old.genId : null;
    return { ...x, lines: { ...(x.lines ?? {}), [sid]: { text: text.slice(0, LINE_MAX_CHARS), genId: keep } } };
  });

  const voiceOptions = vinomVoices.map((v) => ({ value: v.id, label: `${v.name[locale]} · ${v.vinom?.style?.[locale] ?? v.tone[locale]} · ${t(`lang.${v.lang === 'ar' ? 'ar' : 'en'}`)}` }));
  // seconds in the site's own digits (1, 2, 3 in both languages, as on every other screen)
  const sec = (n: number) => String(Math.round(n * 10) / 10);
  // the storyboard numbers its scene titles ("1. …"); the label already says «المشهد 1»
  const sceneName = (title?: string) => (title ?? '').replace(/^\s*\d+\s*[.\-)·:]\s*/, '').trim();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg" data-testid="film-sound-dialog">
        <DialogHeader>
          <DialogTitle>{t('title')}</DialogTitle>
          <DialogDescription>{t('body')}</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-6">
          {filmSec === 0 && <p className="rounded-md bg-surface-2 p-3 t-caption text-text-muted">{t('empty')}</p>}

          {/* ---------------------------------------------------------- music */}
          <section className="space-y-3" aria-labelledby="fs-music" data-testid="film-sound-music">
            <h3 id="fs-music" className="inline-flex items-center gap-2 t-label"><Music className="size-4" />{t('music.title')}</h3>
            <p className="t-caption text-text-muted">{t(join?.title === false && join?.end === false ? 'music.body' : 'music.bodyCards', { s: musicSeconds(filmSec || 1) })}</p>
            <textarea
              value={musicPrompt} maxLength={400} onChange={(e) => setMusicPrompt(e.target.value)} rows={2} dir="auto"
              aria-label={t('music.prompt')} className="w-full resize-none rounded-md border border-line bg-surface-2 p-3 t-body focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember"
            />
            <p className="t-caption text-text-muted">{t('music.promptHint')}</p>
            <StatusRow
              st={music} what={t('music.what')} testid="film-sound-music-status" t={t}
              onRemove={a.music ? () => onAudio((x) => ({ ...x, music: null }), true) : undefined}
            />
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" onClick={makeMusic} disabled={!musicPrompt.trim() || filmSec === 0 || busy !== null || music.s === 'pending' || musicQuote.data?.total === undefined} data-testid="film-sound-music-make">
                {busy === 'music' ? <Loader2 className="animate-spin" /> : music.s === 'ready' ? <RotateCcw /> : <Sparkles />}
                {music.s === 'ready' ? t('music.again') : t('music.make')}
                <Price q={musicQuote} t={t} />
              </Button>
            </div>
            {musicShort && <p className="t-caption text-warning" data-testid="film-sound-music-short">{t('music.short', { have: sec(musicShort), need: sec(musicSeconds(filmSec)) })}</p>}
            {errs.music && <ErrorBox text={errs.music} />}
            {musicQuote.error && !!musicPrompt.trim() && filmSec > 0 && <ErrorBox text={t('errors.price')} />}
          </section>

          {/* ---------------------------------------------------------- narrator */}
          <section className="space-y-3" aria-labelledby="fs-voice" data-testid="film-sound-voice">
            <h3 id="fs-voice" className="inline-flex items-center gap-2 t-label"><Mic className="size-4" />{t('voice.title')}</h3>
            <p className="t-caption text-text-muted">{t('voice.body')}</p>
            <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
              <div className="flex items-center gap-2">
                <Select value={voiceId} onValueChange={(v) => onAudio((x) => ({ ...x, voice: v }))} options={voiceOptions} ariaLabel={t('voice.pick')} className="min-w-0 flex-1" />
                {voice.vinom?.sample && <Sample url={voice.vinom.sample} label={t('voice.sample', { name: voice.name[locale] })} />}
              </div>
              <Segmented
                value={model} onChange={(m) => onAudio((x) => ({ ...x, voiceModel: m as NarrationModel }))} ariaLabel={t('voice.quality')} size="sm"
                options={[{ value: 'eleven-v3', label: t('voice.v3') }, { value: 'eleven-flash-v2-5', label: t('voice.flash') }]}
              />
            </div>
            <p className="t-caption text-text-muted">{model === 'eleven-v3' ? t('voice.v3Hint') : t('voice.flashHint')}</p>

            <ol className="space-y-3">
              {scenes.map((sc, i) => {
                const line = lineOf(sc.id);
                const r = reqs[i];
                const est = r ? speechSeconds(r.prompt, lang) : 0;
                const fit = r ? lineFit(est, sceneSec[i]) : 'ok';
                const st = statusOf(line?.genId, byId);
                const real = line?.genId ? measured[line.genId] : undefined;
                const realFit = real !== undefined ? lineFit(real, sceneSec[i]) : null;
                return (
                  <li key={sc.id} className="space-y-2 rounded-md border border-line p-3" data-testid={`film-sound-line-${i + 1}`}>
                    <div className="flex items-center justify-between gap-2 t-caption">
                      <span className="t-label">{t('voice.scene', { n: i + 1 })}{sceneName(sc.title) ? ` · ${sceneName(sc.title)}` : ''}</span>
                      <span className="text-text-muted">{t('voice.sceneSec', { s: sec(sceneSec[i]) })}</span>
                    </div>
                    <textarea
                      value={line?.text ?? ''} maxLength={LINE_MAX_CHARS} rows={2} dir={lang === 'ar' ? 'rtl' : 'ltr'}
                      onChange={(e) => setText(sc.id, e.target.value)} placeholder={t('voice.linePh')} aria-label={t('voice.line', { n: i + 1 })}
                      className="w-full resize-none rounded-md border border-line bg-surface-2 p-3 t-body focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember"
                    />
                    {r && (
                      <p className={`t-caption ${fit === 'long' ? 'text-danger' : fit === 'tight' ? 'text-warning' : 'text-text-muted'}`} data-testid={`film-sound-fit-${i + 1}`}>
                        {t(`voice.fit.${fit}`, { est: sec(est), s: sec(sceneSec[i]) })}
                      </p>
                    )}
                    {line?.text && !line.genId && st.s === 'none' && r && <p className="t-caption text-text-muted">{t('voice.notMade')}</p>}
                    <StatusRow st={st} what={t('voice.what')} t={t} onDuration={(d) => line?.genId && setMeasured((m) => ({ ...m, [line.genId!]: d }))} />
                    {realFit === 'long' && <p className="t-caption text-warning">{t('voice.realLong', { real: sec(real!), s: sec(sceneSec[i]) })}</p>}
                    {r && (
                      <Button
                        size="sm" variant={st.s === 'ready' ? 'ghost' : 'secondary'} disabled={busy !== null || st.s === 'pending' || fit === 'long' || priceOf(r) === undefined}
                        onClick={async () => { setBusy(`line:${sc.id}`); await makeLine(sc.id); setBusy(null); }} data-testid={`film-sound-line-make-${i + 1}`}
                      >
                        {busy === `line:${sc.id}` ? <Loader2 className="animate-spin" /> : st.s === 'ready' ? <RotateCcw /> : <Mic />}
                        {st.s === 'ready' ? t('voice.again') : t('voice.make')}
                        <PriceN n={priceOf(r)} loading={lineQuotes.loading} t={t} />
                      </Button>
                    )}
                    {errs[`line:${sc.id}`] && <ErrorBox text={errs[`line:${sc.id}`]} />}
                  </li>
                );
              })}
            </ol>
            {todo.length > 1 && (
              <Button onClick={makeAll} disabled={busy !== null || lineQuotes.loading || !!lineQuotes.error} data-testid="film-sound-make-all">
                {busy === 'all' ? <Loader2 className="animate-spin" /> : <Mic />}
                {t('voice.makeAll', { n: todo.length })}
                <PriceN n={lineQuotes.loading ? undefined : todoTotal} loading={lineQuotes.loading} t={t} />
              </Button>
            )}
            {lineQuotes.error && <p className="t-caption text-danger">{t('errors.price')}</p>}
          </section>

          {/* ---------------------------------------------------------- sound effects (film.sfx) */}
          {sfxOn && (
            <section className="space-y-3" aria-labelledby="fs-sfx" data-testid="film-sound-sfx">
              <h3 id="fs-sfx" className="inline-flex items-center gap-2 t-label"><AudioLines className="size-4" />{t('sfx.title')}</h3>
              <p className="t-caption text-text-muted">{t('sfx.body')}</p>
              {shotList.length === 0 ? <p className="t-caption text-text-muted">{t('sfx.empty')}</p> : (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button size="sm" variant="secondary" onClick={suggest} disabled={suggesting || busy !== null || shotList.every((x) => sfxOf(x.shot.id)?.text?.trim())} data-testid="film-sound-sfx-suggest">
                      {suggesting ? <Loader2 className="animate-spin" /> : <Wand2 />}
                      {shotList.some((x) => sfxOf(x.shot.id)?.text?.trim()) ? t('sfx.suggestAgain') : t('sfx.suggest')}
                    </Button>
                    <span className="t-caption text-text-muted">{t('sfx.suggestHint')}</span>
                  </div>
                  {errs.suggest && <ErrorBox text={errs.suggest} />}
                  <ol className="space-y-2">
                    {shotList.map((x, k) => {
                      const it = sfxOf(x.shot.id);
                      const r = sfxReqs[k];
                      const st = statusOf(it?.genId, byId);
                      const on = !!it?.on;
                      return (
                        <li key={x.shot.id} className={`space-y-2 rounded-md border p-3 ${on ? 'border-ember/50' : 'border-line'}`} data-testid={`film-sound-sfx-${x.label}`}>
                          <div className="flex min-h-[44px] items-center gap-3">
                            <Switch
                              id={`fs-sfx-${x.shot.id}`} checked={on} aria-label={t('sfx.on', { n: x.label })}
                              onCheckedChange={(v) => setSfx(x.shot.id, (o) => ({ on: v, text: o?.text ?? '', prompt: o?.prompt ?? null, genId: o?.genId ?? null }))}
                            />
                            <label htmlFor={`fs-sfx-${x.shot.id}`} className="t-label">{t('sfx.shot', { n: x.label })}</label>
                            <span className="ms-auto t-caption text-text-muted">{t('sfx.shotSec', { s: sec(sfxSeconds(x.shot.duration)) })}</span>
                          </div>
                          <input
                            value={it?.text ?? ''} maxLength={SFX_TEXT_MAX} dir="auto" placeholder={t('sfx.textPh')} aria-label={t('sfx.text', { n: x.label })}
                            onChange={(e) => setSfx(x.shot.id, (o) => editSfx(o, e.target.value))}
                            className="h-11 w-full rounded-md border border-line bg-surface-2 px-3 t-body focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember"
                          />
                          {on && it?.text?.trim() && !it.prompt && st.s === 'none' && <p className="t-caption text-text-muted">{t('sfx.edited')}</p>}
                          {on && r && st.s === 'none' && <p className="t-caption text-text-muted">{t('sfx.notMade')}</p>}
                          <StatusRow st={st} what={t('sfx.what')} t={t} />
                          {on && r && (
                            <Button
                              size="sm" variant={st.s === 'ready' ? 'ghost' : 'secondary'} disabled={busy !== null || st.s === 'pending' || sfxPrice(r) === undefined}
                              onClick={async () => { setBusy(`sfx:${x.shot.id}`); await makeSfx(x.shot.id, x.shot.duration); setBusy(null); }} data-testid={`film-sound-sfx-make-${x.label}`}
                            >
                              {busy === `sfx:${x.shot.id}` ? <Loader2 className="animate-spin" /> : st.s === 'ready' ? <RotateCcw /> : <AudioLines />}
                              {st.s === 'ready' ? t('sfx.again') : t('sfx.make')}
                              <PriceN n={sfxPrice(r)} loading={sfxQuotes.loading} t={t} />
                            </Button>
                          )}
                          {errs[`sfx:${x.shot.id}`] && <ErrorBox text={errs[`sfx:${x.shot.id}`]} />}
                        </li>
                      );
                    })}
                  </ol>
                  {/* the grand total, before anything is made */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-surface-2 p-3" aria-live="polite" data-testid="film-sound-sfx-total">
                    <span className="t-caption">
                      {sfxTodo.length === 0 ? t('sfx.totalNone') : sfxQuotes.loading ? t('pricing') : t('sfx.total', { n: sfxTodo.length, total: sfxTotal })}
                    </span>
                    {sfxTodo.length > 0 && (
                      <Button size="sm" onClick={makeAllSfx} disabled={busy !== null || sfxQuotes.loading || !!sfxQuotes.error} data-testid="film-sound-sfx-make-all">
                        {busy === 'sfxAll' ? <Loader2 className="animate-spin" /> : <AudioLines />}
                        {t('sfx.makeAll', { n: sfxTodo.length })}
                        <PriceN n={sfxQuotes.loading ? undefined : sfxTotal} loading={sfxQuotes.loading} t={t} />
                      </Button>
                    )}
                  </div>
                  {sfxQuotes.error && <p className="t-caption text-danger">{t('errors.price')}</p>}
                </>
              )}
            </section>
          )}

          {/* ---------------------------------------------------------- levels */}
          <section className="space-y-3" aria-labelledby="fs-levels" data-testid="film-sound-levels">
            <h3 id="fs-levels" className="inline-flex items-center gap-2 t-label"><Volume2 className="size-4" />{t('levels.title')}</h3>
            {(sfxOn ? (['shots', 'music', 'voice', 'sfx'] as const) : (['shots', 'music', 'voice'] as const)).map((k) => (
              <div key={k} className="grid grid-cols-[7rem_1fr_3rem] items-center gap-3">
                <span id={`fs-l-${k}`} className="t-caption">{t(`levels.${k}`)}</span>
                <Slider
                  value={[levels[k]]} min={0} max={100} step={5} aria-labelledby={`fs-l-${k}`}
                  onValueChange={([v]) => onAudio((x) => ({ ...x, levels: { ...levelsOf(x), [k]: v } }))}
                />
                <span className="text-end font-mono t-caption" dir="ltr">{levels[k]}%</span>
              </div>
            ))}
            <p className="t-caption text-text-muted">{t('levels.hint')}</p>
            <div className="flex min-h-[44px] items-center justify-between gap-3">
              <label htmlFor="fs-subs" className="t-label">{t('subs.title')}<span className="block t-caption text-text-muted">{t('subs.hint')}</span></label>
              <Switch id="fs-subs" checked={a.subtitles !== false} onCheckedChange={(v) => onAudio((x) => ({ ...x, subtitles: v }))} />
            </div>
          </section>
        </DialogBody>
        <DialogFooter>
          <p className="me-auto t-caption text-text-muted">{t('footer')}</p>
          <Button onClick={() => onOpenChange(false)} data-testid="film-sound-done">{t('done')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

type T = ReturnType<typeof useTranslations>;

function Price({ q, t }: { q: { data?: { total: number }; isLoading: boolean; error: unknown }; t: T }) {
  return <PriceN n={q.data?.total} loading={q.isLoading} error={!!q.error} t={t} />;
}
function PriceN({ n, loading, error, t }: { n?: number; loading?: boolean; error?: boolean; t: T }) {
  if (error) return <span className="ms-1 opacity-80">· {t('errors.priceShort')}</span>;
  if (n === undefined) return loading ? <Loader2 className="ms-1 size-3 animate-spin" aria-label={t('pricing')} /> : null;
  return <span className="ms-1 font-mono opacity-90" data-testid="film-sound-price">· {n} ✦</span>;
}

function StatusRow({ st, what, t, testid, onRemove, onDuration }: {
  st: { s: Status; url?: string }; what: string; t: T; testid?: string; onRemove?: () => void; onDuration?: (sec: number) => void;
}) {
  if (st.s === 'none') return null;
  return (
    <div className="space-y-2" data-testid={testid} aria-live="polite">
      {st.s === 'pending' && <p className="inline-flex items-center gap-2 t-caption text-text-muted"><Loader2 className="size-4 animate-spin" />{t('status.pending', { what })}</p>}
      {st.s === 'failed' && <p className="inline-flex items-center gap-2 t-caption text-danger"><AlertTriangle className="size-4" />{t('status.failed', { what })}</p>}
      {st.s === 'ready' && st.url && (
        <div className="flex items-center gap-2">
          <CheckCircle2 className="size-4 shrink-0 text-success" aria-label={t('status.ready')} />
          {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
          <audio src={st.url} controls preload="metadata" className="h-10 min-w-0 flex-1" onLoadedMetadata={(e) => { const d = e.currentTarget.duration; if (Number.isFinite(d)) onDuration?.(d); }} />
        </div>
      )}
      {onRemove && (
        <Button size="sm" variant="ghost" onClick={onRemove}><Trash2 />{t('music.remove')}</Button>
      )}
    </div>
  );
}

function ErrorBox({ text }: { text: string }) {
  return (
    <div role="alert" className="flex items-start gap-2 rounded-md border border-danger/40 bg-danger/10 p-3 t-caption" data-testid="film-sound-error">
      <AlertTriangle className="mt-0.5 size-4 shrink-0 text-danger" />
      <p>{text}</p>
    </div>
  );
}

function Sample({ url, label }: { url: string; label: string }) {
  const ref = React.useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = React.useState(false);
  React.useEffect(() => () => ref.current?.pause(), []);
  return (
    <>
      <Button
        size="icon" variant="secondary" aria-label={label} aria-pressed={playing} className="size-11 shrink-0"
        onClick={() => { const el = ref.current; if (!el) return; if (el.paused) { void el.play().catch(() => setPlaying(false)); } else el.pause(); }}
      >
        {playing ? <Pause /> : <Play />}
      </Button>
      <audio ref={ref} src={url} preload="none" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} className="hidden" />
    </>
  );
}
