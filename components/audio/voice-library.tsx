'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Check, Pause, Play } from 'lucide-react';
import { GenArt } from '@/components/media/gen-art';
import { Badge } from '@/components/ui/badge';
import { Segmented } from '@/components/ui/controls';
import { cn, l10n } from '@/lib/utils';
import { pickAudio } from '@/lib/samples';
import { voices, type Voice } from './audio-data';
import { waveBars } from './waveform-player';

import { useSessionState } from '@/lib/use-session-state';
/** Voice library: filter by language, select a voice, preview it with the demo clip. */
export function VoiceLibrary({ value, onChange }: { value: string; onChange: (v: Voice) => void }) {
  const t = useTranslations('audio');
  const locale = useLocale();
  const [filter, setFilter] = useSessionState<'all' | 'ar' | 'en'>('filter', 'all');
  const [playing, setPlaying] = React.useState<string | null>(null);
  const audioRef = React.useRef<HTMLAudioElement | null>(null);

  React.useEffect(() => () => { audioRef.current?.pause(); }, []);

  const preview = (v: Voice) => {
    if (!audioRef.current) {
      audioRef.current = new Audio();
      audioRef.current.addEventListener('ended', () => setPlaying(null));
    }
    const a = audioRef.current;
    if (playing === v.id) { a.pause(); setPlaying(null); return; }
    a.src = pickAudio('voice', v.id).file;
    a.playbackRate = v.rate;
    (a as HTMLAudioElement & { preservesPitch?: boolean }).preservesPitch = false;
    a.play().then(() => setPlaying(v.id)).catch(() => setPlaying(null));
  };

  const list = voices.filter((v) => filter === 'all' || v.lang === filter);
  return (
    <div data-testid="voice-library">
      <Segmented size="sm" value={filter} onChange={setFilter} ariaLabel={t('tts.filter')} className="mb-2.5 flex w-full [&>button]:flex-1"
        options={[{ value: 'all', label: t('tts.all') }, { value: 'ar', label: t('tts.arabic') }, { value: 'en', label: t('tts.english') }]} />
      <div role="radiogroup" aria-label={t('tts.voice')} className="grid max-h-[340px] grid-cols-1 gap-2 overflow-y-auto pe-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-1">
        {list.map((v) => {
          const selected = v.id === value;
          return (
            <div key={v.id} className={cn('flex items-center gap-2.5 rounded-md border p-2 transition-colors', selected ? 'border-text/60 bg-surface-3' : 'border-line hover:bg-surface-3')}>
              <button type="button" role="radio" aria-checked={selected} onClick={() => onChange(v)} className="flex min-w-0 flex-1 items-center gap-2.5 text-start" data-testid={`voice-${v.id}`}>
                <GenArt seed={v.seed} className="grid size-10 shrink-0 place-items-center rounded-full">
                  <span className="grid size-10 place-items-center text-[15px] font-bold text-bone">{l10n(v.name, locale).slice(0, 1)}</span>
                </GenArt>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 t-label text-text">
                    {l10n(v.name, locale)}
                    {selected ? <Check className="size-3.5" /> : null}
                    {v.tags?.includes('new') ? <Badge variant="new">{t('tts.new')}</Badge> : null}
                  </span>
                  <span className="block truncate t-caption text-text-muted">{t(`dialect.${v.dialect}`)} · {t(`gender.${v.gender}`)} · {l10n(v.tone, locale)}</span>
                </span>
              </button>
              <MiniWave seed={v.seed} active={playing === v.id} />
              <button type="button" onClick={() => preview(v)} aria-label={t(playing === v.id ? 'tts.stopPreview' : 'tts.preview', { name: l10n(v.name, locale) })} aria-pressed={playing === v.id}
                className="grid size-10 shrink-0 place-items-center rounded-full bg-surface-2 text-text hover:bg-surface-1" data-testid={`voice-preview-${v.id}`}>
                {playing === v.id ? <Pause className="size-4 fill-current" /> : <Play className="size-4 fill-current" />}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function MiniWave({ seed, active }: { seed: string; active: boolean }) {
  const bars = React.useMemo(() => waveBars(seed, 8), [seed]);
  return (
    <span aria-hidden className="hidden h-6 w-10 items-center gap-[2px] min-[380px]:flex" dir="ltr">
      {bars.map((h, i) => <span key={i} className={cn('w-[3px] rounded-full transition-colors', active ? 'bg-text' : 'bg-text-muted/40')} style={{ height: `${h * 100}%` }} />)}
    </span>
  );
}
