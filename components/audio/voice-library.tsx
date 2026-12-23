'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Check, Pause, Play } from 'lucide-react';
import { GenArt } from '@/components/media/gen-art';
import { Badge } from '@/components/ui/badge';
import { Segmented } from '@/components/ui/controls';
import { useCatalog, useFeature } from '@/lib/api/catalog';
import { cn, l10n } from '@/lib/utils';
import { pickAudio } from '@/lib/samples';
import { useSessionState } from '@/lib/use-session-state';
import { visibleVoices, type Voice } from './audio-data';
import { claim, waveBars } from './waveform-player';

/** The voices.vinom switch: the 20 VINOM voices (real samples, portraits) instead of the earlier list. */
export const VINOM_VOICES_FLAG = 'voices.vinom';

/** One sample plays at a time (here and in every waveform player on the page), with its progress. */
function useSamplePlayer() {
  const ref = React.useRef<HTMLAudioElement | null>(null);
  const [state, setState] = React.useState<{ id: string | null; pos: number; d: number; failed: string | null }>({ id: null, pos: 0, d: 0, failed: null });
  React.useEffect(() => () => { ref.current?.pause(); }, []);
  const toggle = React.useCallback((v: Voice) => {
    if (!ref.current) {
      const a = new Audio();
      a.preload = 'none';
      a.addEventListener('timeupdate', () => setState((s) => ({ ...s, pos: a.currentTime, d: Number.isFinite(a.duration) ? a.duration : s.d })));
      a.addEventListener('ended', () => setState((s) => ({ ...s, id: null, pos: 0 })));
      a.addEventListener('pause', () => setState((s) => (a.ended ? s : { ...s, id: null })));
      ref.current = a;
    }
    const a = ref.current;
    if (state.id === v.id) { a.pause(); return; }
    const src = v.vinom?.sample ?? pickAudio('voice', v.id).file;
    if (!a.src.endsWith(src)) { a.src = src; setState({ id: null, pos: 0, d: v.vinom?.sec ?? 0, failed: null }); }
    a.playbackRate = v.vinom ? 1 : v.rate;
    (a as HTMLAudioElement & { preservesPitch?: boolean }).preservesPitch = !!v.vinom;
    claim(a);
    a.play().then(() => setState((s) => ({ ...s, id: v.id, failed: null }))).catch(() => setState((s) => ({ ...s, id: null, failed: v.id })));
  }, [state.id]);
  return { ...state, toggle };
}

/** Voice library: filter by language, select a voice, hear its sample. */
export function VoiceLibrary({ value, onChange }: { value: string; onChange: (v: Voice) => void }) {
  const t = useTranslations('audio');
  const locale = useLocale();
  const catalog = useCatalog();
  const vinomOn = useFeature(VINOM_VOICES_FLAG);
  const [filter, setFilter] = useSessionState<'all' | 'ar' | 'en'>('filter', 'all');
  const player = useSamplePlayer();
  const all = visibleVoices(vinomOn);

  // the chosen voice must be one the picker shows (e.g. after the switch changes)
  React.useEffect(() => {
    if (catalog.data && all.length && !all.some((v) => v.id === value)) onChange(all[0]);
  }, [catalog.data, vinomOn]); // eslint-disable-line react-hooks/exhaustive-deps

  const list = all.filter((v) => filter === 'all' || v.lang === filter);
  return (
    <div data-testid="voice-library">
      <Segmented size="sm" value={filter} onChange={setFilter} ariaLabel={t('tts.filter')} className="mb-2.5 flex w-full [&>button]:flex-1"
        options={[{ value: 'all', label: t('tts.all') }, { value: 'ar', label: t('tts.arabic') }, { value: 'en', label: t('tts.english') }]} />
      <div role="radiogroup" aria-label={t('tts.voice')} className={cn('grid grid-cols-1 gap-2 overflow-y-auto pe-1 sm:grid-cols-2 lg:grid-cols-1', vinomOn ? 'max-h-[460px]' : 'max-h-[340px]')}>
        {list.map((v) => v.vinom
          ? <VinomVoiceCard key={v.id} v={v} selected={v.id === value} onSelect={() => onChange(v)} player={player} />
          : <LegacyVoiceRow key={v.id} v={v} selected={v.id === value} onSelect={() => onChange(v)} playing={player.id === v.id} onPreview={() => player.toggle(v)} locale={locale} />)}
      </div>
      {player.failed ? <p role="status" className="t-caption mt-2 text-danger">{t('tts.previewFailed')}</p> : null}
    </div>
  );
}

type Player = ReturnType<typeof useSamplePlayer>;

/** A VINOM voice: portrait, name, "VINOM pick", dialect · gender · style, sample with progress and a live waveform. */
export function VinomVoiceCard({ v, selected, onSelect, player, size = 'md' }: { v: Voice; selected?: boolean; onSelect?: () => void; player: Player; size?: 'md' | 'lg' }) {
  const t = useTranslations('audio');
  const locale = useLocale();
  const name = l10n(v.name, locale);
  const playing = player.id === v.id;
  const dur = playing && player.d ? player.d : (v.vinom?.sec ?? 0);
  const pct = playing && dur ? Math.min(100, (player.pos / dur) * 100) : 0;
  const img = size === 'lg' ? 'size-16' : 'size-12';
  const body = (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={v.vinom!.portrait} alt="" width={256} height={256} loading="lazy" decoding="async"
        className={cn(img, 'shrink-0 rounded-full object-cover ring-2 transition-shadow', selected || playing ? 'ring-ember' : 'ring-line')} />
      <span className="min-w-0 flex-1">
        <span className="t-label flex flex-wrap items-center gap-1.5 text-text">
          <span className="truncate">{name}</span>
          {selected ? <Check className="size-3.5 text-ember-ink" aria-hidden /> : null}
          <Badge variant="new">{t('tts.vinomPick')}</Badge>
        </span>
        <span className="mt-1 flex flex-wrap gap-1">
          <Badge>{t(`dialect.${v.dialect}`)}</Badge>
          <Badge>{t(`gender.${v.gender}`)}</Badge>
          <Badge>{l10n(v.vinom!.style, locale)}</Badge>
        </span>
        <span className="mt-1.5 flex items-center gap-2" dir="ltr">
          <span className="h-1 flex-1 overflow-hidden rounded-full bg-surface-3" aria-hidden>
            <span className="block h-full rounded-full bg-ember transition-[width] duration-200 ease-linear" style={{ width: `${pct}%` }} />
          </span>
          <span className="t-mono text-[11px] tabular-nums text-text-muted">{fmt(playing ? player.pos : 0)} / {fmt(dur)}</span>
        </span>
      </span>
    </>
  );
  return (
    <div className={cn('flex items-center gap-2.5 rounded-lg border p-2.5 transition-colors', selected ? 'border-ember bg-ember/5 ring-1 ring-ember' : 'border-line hover:bg-surface-3')} data-testid={`voice-card-${v.id}`}>
      {onSelect
        ? <button type="button" role="radio" aria-checked={!!selected} onClick={onSelect} className="flex min-w-0 flex-1 items-center gap-3 text-start" data-testid={`voice-${v.id}`}>{body}</button>
        : <div className="flex min-w-0 flex-1 items-center gap-3">{body}</div>}
      <LiveWave seed={v.seed} active={playing} />
      <button type="button" onClick={() => player.toggle(v)} aria-pressed={playing}
        aria-label={playing ? t('tts.stopPreview', { name }) : t('tts.preview', { name })}
        className={cn('grid size-11 shrink-0 place-items-center rounded-full transition-colors', playing ? 'bg-ember text-on-ember' : 'bg-surface-2 text-text hover:bg-surface-1')}
        data-testid={`voice-preview-${v.id}`}>
        {playing ? <Pause className="size-4 fill-current" /> : <Play className="size-4 fill-current" />}
      </button>
    </div>
  );
}

const fmt = (s: number) => { const n = Math.max(0, Math.round(s)); return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`; };

function LegacyVoiceRow({ v, selected, onSelect, playing, onPreview, locale }: { v: Voice; selected: boolean; onSelect: () => void; playing: boolean; onPreview: () => void; locale: string }) {
  const t = useTranslations('audio');
  return (
    <div className={cn('flex items-center gap-2.5 rounded-md border p-2 transition-colors', selected ? 'border-text/60 bg-surface-3' : 'border-line hover:bg-surface-3')}>
      <button type="button" role="radio" aria-checked={selected} onClick={onSelect} className="flex min-w-0 flex-1 items-center gap-2.5 text-start" data-testid={`voice-${v.id}`}>
        <GenArt seed={v.seed} className="grid size-10 shrink-0 place-items-center rounded-full">
          <span className="grid size-10 place-items-center text-[15px] font-bold text-bone">{l10n(v.name, locale).slice(0, 1)}</span>
        </GenArt>
        <span className="min-w-0 flex-1">
          <span className="t-label flex items-center gap-1.5 text-text">
            {l10n(v.name, locale)}
            {selected ? <Check className="size-3.5" /> : null}
            {v.tags?.includes('new') ? <Badge variant="new">{t('tts.new')}</Badge> : null}
          </span>
          <span className="t-caption block truncate text-text-muted">{t(`dialect.${v.dialect}`)} · {t(`gender.${v.gender}`)} · {l10n(v.tone, locale)}</span>
        </span>
      </button>
      <LiveWave seed={v.seed} active={playing} />
      <button type="button" onClick={onPreview} aria-label={playing ? t('tts.stopPreview', { name: l10n(v.name, locale) }) : t('tts.preview', { name: l10n(v.name, locale) })} aria-pressed={playing}
        className="grid size-10 shrink-0 place-items-center rounded-full bg-surface-2 text-text hover:bg-surface-1" data-testid={`voice-preview-${v.id}`}>
        {playing ? <Pause className="size-4 fill-current" /> : <Play className="size-4 fill-current" />}
      </button>
    </div>
  );
}

/** Bars that dance while the sample plays (still under reduced motion). */
function LiveWave({ seed, active }: { seed: string; active: boolean }) {
  const bars = React.useMemo(() => waveBars(seed, 8), [seed]);
  return (
    <span aria-hidden className="hidden h-6 w-10 items-center gap-[2px] min-[380px]:flex" dir="ltr">
      {bars.map((h, i) => (
        <span key={i}
          className={cn('w-[3px] origin-center rounded-full transition-colors', active ? 'bg-ember motion-safe:animate-[vinom-wave_0.9s_ease-in-out_infinite]' : 'bg-text-muted/40')}
          style={{ height: `${h * 100}%`, animationDelay: `${(i % 4) * 0.12}s` }} />
      ))}
    </span>
  );
}

/** Public showcase of the 20 VINOM voices (tools page): listen only, one at a time. */
export function VinomVoicesShowcase() {
  const t = useTranslations('audio');
  const player = useSamplePlayer();
  const [filter, setFilter] = React.useState<'ar' | 'en'>('ar');
  const list = visibleVoices(true).filter((v) => v.lang === filter);
  return (
    <div data-testid="vinom-voices">
      <Segmented size="sm" value={filter} onChange={setFilter} ariaLabel={t('tts.filter')} className="mb-4 flex w-full max-w-xs [&>button]:flex-1"
        options={[{ value: 'ar', label: t('tts.arabic') }, { value: 'en', label: t('tts.english') }]} />
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {list.map((v) => <VinomVoiceCard key={v.id} v={v} player={player} size="lg" />)}
      </div>
      {player.failed ? <p role="status" className="t-caption mt-2 text-danger">{t('tts.previewFailed')}</p> : null}
    </div>
  );
}
