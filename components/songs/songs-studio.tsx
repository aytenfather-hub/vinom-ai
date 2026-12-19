'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useMutation } from '@tanstack/react-query';
import { Loader2, Music2, PenLine } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import { Progress } from '@/components/ui/controls';
import { GenerateButton, type GenerateState } from '@/components/studio/generate-button';
import { ResultActions, StatusLine, audioActions } from '@/components/studio/result-card';
import { WaveformPlayer } from '@/components/audio/waveform-player';
import { api, ApiClientError } from '@/lib/api/client';
import { useFeature } from '@/lib/api/catalog';
import { useCostPreview, useCreateGeneration, useGenerations, useMe } from '@/lib/api/hooks';
import { useUi } from '@/lib/stores/ui';
import { SONG_DIALECTS, SONG_LYRICS_MAX, SONG_MODEL, SONG_TEMPLATES, type SongDialect, type SongTemplate } from '@/lib/songs/catalog';
import { cn, fmtRelative } from '@/lib/utils';

type Draft = { title: string; style: string; lyrics: string };

/** /app/songs — songs studio (flag `studio.songs`): idea → Claude writes lyrics in the dialect → edit → MiniMax Music sings it. */
export function SongsStudio() {
  const on = useFeature('studio.songs');
  const t = useTranslations('songs');
  const locale = useLocale();
  const { data: me } = useMe();
  const openModal = useUi((s) => s.openModal);
  const create = useCreateGeneration();
  const [template, setTemplate] = React.useState<SongTemplate>('birthday');
  const [dialect, setDialect] = React.useState<SongDialect>(locale === 'ar' ? 'gulf' : 'english');
  const [idea, setIdea] = React.useState('');
  const [draft, setDraft] = React.useState<Draft | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [started, setStarted] = React.useState<string[]>([]);

  const write = useMutation({
    mutationFn: () => api<Draft>('/api/songs/lyrics', { method: 'POST', body: { idea: idea.trim(), template, dialect } }),
    onSuccess: (d) => setDraft(d),
    onError: (e) => toast.error(e instanceof ApiClientError && (e.code === 'song_limit' || e.code === 'prompt_blocked') ? e.message : t('errors.write')),
  });

  const params = { model: SONG_MODEL, lyrics: draft?.lyrics ?? '' };
  const { quote, error } = useCostPreview('audio.song', params);
  const gens = useGenerations({ toolPrefix: 'audio.song', limit: 20 });
  const items = gens.data?.items ?? [];
  const active = items.find((g) => started.includes(g.id) && (g.status === 'queued' || g.status === 'running')) ?? null;

  if (!on) return <div className="mx-auto max-w-3xl p-6 t-body text-text-muted" data-testid="songs-soon">{t('soon')}</div>;

  let state: GenerateState = 'ready';
  if (!draft || !draft.lyrics.trim() || !draft.style.trim() || !quote || error) state = 'invalid';
  else if (me && me.wallet.balance < quote.total) state = 'insufficient';
  else if (submitting) state = 'submitting';

  const generate = async () => {
    if (!draft) return;
    setSubmitting(true);
    try {
      const g = await create.mutateAsync({ tool: 'audio.song', prompt: draft.style.trim(), params: { model: SONG_MODEL, lyrics: draft.lyrics.trim() } });
      setStarted((s) => [g.id, ...s]);
      toast.success(t('started'));
    } catch (e) {
      if (!(e instanceof ApiClientError && e.code === 'insufficient_credits')) toast.error(e instanceof ApiClientError && e.code === 'concurrency_limit' ? t('errors.busy') : t('errors.generic'));
    } finally { setSubmitting(false); }
  };

  return (
    <div className="mx-auto w-full max-w-[1100px] space-y-6 px-3 py-6 sm:px-6 lg:py-8" data-testid="songs-studio">
      <header>
        <h1 className="t-display-m text-text">{t('title')}</h1>
        <p className="mt-1 max-w-2xl t-body text-text-muted">{t('subtitle')}</p>
      </header>

      <section className="space-y-4 rounded-lg border border-line bg-surface-1 p-4" aria-labelledby="song-step-1">
        <h2 id="song-step-1" className="t-label text-text">{t('step1')}</h2>
        <div>
          <p className="mb-2 t-caption text-text-muted">{t('template')}</p>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t('template')}>
            {SONG_TEMPLATES.map((k) => (
              <button key={k} type="button" role="radio" aria-checked={template === k} onClick={() => setTemplate(k)} data-testid={`song-template-${k}`}
                className={cn('rounded-md border px-3 py-1.5 t-label', template === k ? 'border-text bg-surface-2 text-text' : 'border-line text-text-muted hover:text-text')}>
                {t(`templates.${k}`)}
              </button>
            ))}
          </div>
        </div>
        <div>
          <p className="mb-2 t-caption text-text-muted">{t('dialect')}</p>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t('dialect')}>
            {SONG_DIALECTS.map((k) => (
              <button key={k} type="button" role="radio" aria-checked={dialect === k} onClick={() => setDialect(k)} data-testid={`song-dialect-${k}`}
                className={cn('rounded-md border px-3 py-1.5 t-label', dialect === k ? 'border-text bg-surface-2 text-text' : 'border-line text-text-muted hover:text-text')}>
                {t(`dialects.${k}`)}
              </button>
            ))}
          </div>
        </div>
        <label className="block">
          <span className="mb-2 block t-caption text-text-muted">{t('idea')}</span>
          <Textarea value={idea} onChange={(e) => setIdea(e.target.value)} maxLength={800} rows={3} placeholder={t(`ideaHint.${template}`)} dir="auto" data-testid="song-idea" />
        </label>
        <Button onClick={() => write.mutate()} disabled={idea.trim().length < 2 || write.isPending} data-testid="song-write">
          {write.isPending ? <Loader2 className="animate-spin" /> : <PenLine />}{draft ? t('rewrite') : t('write')}
        </Button>
        <p className="t-caption text-text-muted">{t('writeFree')}</p>
      </section>

      {draft ? (
        <section className="space-y-4 rounded-lg border border-line bg-surface-1 p-4" aria-labelledby="song-step-2" data-testid="song-draft">
          <h2 id="song-step-2" className="t-label text-text">{t('step2')}</h2>
          <label className="block">
            <span className="mb-2 block t-caption text-text-muted">{t('songTitle')}</span>
            <Input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} maxLength={80} dir="auto" />
          </label>
          <label className="block">
            <span className="mb-2 block t-caption text-text-muted">{t('style')}</span>
            <Input value={draft.style} onChange={(e) => setDraft({ ...draft, style: e.target.value })} maxLength={300} dir="ltr" data-testid="song-style" />
          </label>
          <label className="block">
            <span className="mb-2 flex justify-between t-caption text-text-muted"><span>{t('lyrics')}</span><span dir="ltr">{draft.lyrics.length}/{SONG_LYRICS_MAX}</span></span>
            <Textarea value={draft.lyrics} onChange={(e) => setDraft({ ...draft, lyrics: e.target.value })} maxLength={SONG_LYRICS_MAX} rows={12} dir={dialect === 'english' ? 'ltr' : 'rtl'} className="font-[inherit] leading-relaxed" data-testid="song-lyrics" />
          </label>
          {error?.code === 'unknown_model' ? <p className="t-caption text-text-muted" data-testid="song-model-off">{t('modelOff')}</p> : null}
          <div className="max-w-sm">
            <GenerateButton quote={quote} state={state} onGenerate={generate} label={t('sing')} progress={active?.progress ?? null} running={active ? 1 : 0}
              onGetCredits={() => openModal('topup', { needed: quote?.total, balance: me?.wallet.balance })} testId="song-generate" />
          </div>
        </section>
      ) : null}

      <section aria-labelledby="song-results" className="space-y-3" data-testid="song-results">
        <h2 id="song-results" className="t-label text-text">{t('mine')}</h2>
        {items.length === 0 ? <p className="t-body text-text-muted">{t('empty')}</p> : null}
        {items.map((g) => (
          <article key={g.id} className="rounded-lg border border-line bg-surface-1 p-3" data-status={g.status}>
            <div className="mb-2 flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2 t-label text-text"><Music2 className="size-4 shrink-0" /><span className="line-clamp-1" dir="auto">{g.prompt || '—'}</span></p>
                <p className="mt-0.5 flex flex-wrap gap-x-2 t-caption text-text-muted"><span>{fmtRelative(g.createdAt, locale)}</span><StatusLine g={g} /></p>
              </div>
              <ResultActions g={g} actions={audioActions} />
            </div>
            {g.status === 'queued' || g.status === 'running' ? <Progress value={g.progress} /> : null}
            {g.outputs.map((o, i) => <WaveformPlayer key={o.id} src={o.url} seed={o.id} duration={o.durationSec} testId={`song-player-${i}`} />)}
          </article>
        ))}
      </section>
    </div>
  );
}
