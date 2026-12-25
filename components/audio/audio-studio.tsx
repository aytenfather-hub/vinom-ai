'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { ArrowLeftRight, Circle, Info, ShieldCheck, Square } from 'lucide-react';
import { DUB_SHORT_SEC, dubIsShort } from '@/lib/catalog/dub-voice';
import { toast } from 'sonner';
import { StudioLayout, SettingGroup, SettingRow } from '@/components/studio/studio-layout';
import { GenerateButton } from '@/components/studio/generate-button';
import { useStudioGenerate } from '@/components/studio/use-generate';
import { ResultsPanel } from '@/components/studio/results-panel';
import { ResultActions, StatusLine, audioActions, genCaption } from '@/components/studio/result-card';
import { PromptBox } from '@/components/studio/prompt-box';
import { OptionChips } from '@/components/studio/pickers';
import type { RefItem } from '@/components/studio/reference-uploader';
import { PillTabs } from '@/components/ui/tabs';
import { Checkbox, Progress, Segmented, Select, Slider, Switch } from '@/components/ui/controls';
import { Input, Textarea } from '@/components/ui/input';
import { SourcePicker } from '@/components/edit/source-picker';
import { talkingSamples } from '@/components/edit/media-utils';
import { DubExample } from './dub-example';
import { toInput, useMediaMeta } from '@/components/edit/media-utils';
import { useGenerations } from '@/lib/api/hooks';
import { useCatalog, useFeature } from '@/lib/api/catalog';
import { Link } from '@/i18n/navigation';
import { cn, fmtDuration, fmtRelative, l10n } from '@/lib/utils';
import { pickAudio } from '@/lib/samples';
import type { Generation } from '@/lib/types';
import { audioTabs, dialectLang, genres, type AudioTab, moods, sfxIdeas, speechLangs, voices, type Voice } from './audio-data';
import { VINOM_VOICES_FLAG, VoiceLibrary } from './voice-library';
import { WaveformPlayer } from './waveform-player';

const toolOf: Record<AudioTab, string> = { tts: 'audio.tts', clone: 'audio.clone', music: 'audio.music', sfx: 'audio.sfx', dub: 'audio.dub' };

const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));

/**
 * Dubbing an audio file, and lip-synced dubbing, do not run yet: hidden (not shown as «soon») until they do.
 * Turn each on here once the dub engine supports it.
 */
const DUB_AUDIO_READY = false;
const DUB_LIPSYNC_READY = false;

export function AudioStudio({ initialTab }: { initialTab: AudioTab }) {
  const t = useTranslations('audio');
  const locale = useLocale();
  const [tab, setTabState] = React.useState<AudioTab>(initialTab);
  const setTab = (v: AudioTab) => {
    setTabState(v);
    const url = new URL(window.location.href);
    url.searchParams.set('tab', v);
    window.history.replaceState(null, '', url.toString());
  };

  // ---- TTS
  const [script, setScript] = React.useState('');
  const [voice, setVoice] = React.useState<Voice>(voices[0]);
  const [lang, setLang] = React.useState<string>(dialectLang[voices[0].dialect]);
  const [speed, setSpeed] = React.useState(1);
  const [pitch, setPitch] = React.useState(0);
  const [stability, setStability] = React.useState(50);
  const [ttsModel, setTtsModelRaw] = React.useState<'eleven-flash-v2-5' | 'eleven-v3'>('eleven-flash-v2-5');
  // The VINOM voices' samples are made on Eleven v3, so v3 is their default until the user picks a model
  const modelPicked = React.useRef(false);
  const setTtsModel = (m: 'eleven-flash-v2-5' | 'eleven-v3') => { modelPicked.current = true; setTtsModelRaw(m); };
  const vinomVoicesOn = useFeature(VINOM_VOICES_FLAG);
  const voiceGuardOn = useFeature('audio.dub_voice_guard');
  const dubExampleOn = useFeature('audio.dub_example');
  React.useEffect(() => { if (vinomVoicesOn && !modelPicked.current) setTtsModelRaw('eleven-v3'); }, [vinomVoicesOn]);
  // ---- Clone
  const [sample, setSample] = React.useState<RefItem | null>(null);
  const [voiceName, setVoiceName] = React.useState('');
  const [consent, setConsent] = React.useState(false);
  const [cloneScript, setCloneScript] = React.useState('');
  // ---- Music
  const [musicPrompt, setMusicPrompt] = React.useState('');
  const [genre, setGenre] = React.useState<string>('oud');
  const [mood, setMood] = React.useState<string>('uplifting');
  const [musicDur, setMusicDur] = React.useState(30);
  const [instrumental, setInstrumental] = React.useState(true);
  // ---- SFX
  const [sfxPrompt, setSfxPrompt] = React.useState('');
  const [sfxDur, setSfxDur] = React.useState(3);
  const [variations, setVariations] = React.useState(2);
  // ---- Dub
  const [dubKind, setDubKind] = React.useState<'video' | 'audio'>('video');
  const [dubMedia, setDubMedia] = React.useState<RefItem | null>(null);
  useMediaMeta(dubMedia, (m) => setDubMedia((x) => (x ? { ...x, ...m } : x)));
  const [srcLang, setSrcLang] = React.useState('auto');
  const [dstLang, setDstLang] = React.useState('ar-gulf');
  const lipSync = false; // dubbing v1: no lip sync yet (hidden until DUB_LIPSYNC_READY)
  const [keepBg, setKeepBg] = React.useState(true);

  const langLabel = (l: string) => (l === 'auto' ? t('lang.auto') : t(`lang.${l}`));
  const dubDuration = clamp(Math.round(dubMedia?.durationSec ?? 1), 1, 300);

  const cfg = React.useMemo(() => {
    switch (tab) {
      case 'tts':
        return { params: { model: ttsModel, chars: Math.max(1, script.length), voice: voice.id, language: lang, speed, pitch, stability }, prompt: script, requirePrompt: true, extraValid: true, inputs: [] };
      case 'clone':
        return {
          params: { model: 'eleven-flash-v2-5', chars: Math.max(1, cloneScript.length), voiceName: voiceName.trim(), consent, sampleSec: Math.round(sample?.durationSec ?? 0) },
          prompt: cloneScript, requirePrompt: true, extraValid: consent && !!sample && voiceName.trim().length > 0, inputs: sample ? [toInput(sample, 'voice-sample')] : [],
        };
      case 'music':
        return { params: { model: 'eleven-music', duration: musicDur, genre, mood, instrumental }, prompt: musicPrompt, requirePrompt: true, extraValid: true, inputs: [] };
      case 'sfx':
        return { params: { model: 'eleven-sfx', duration: sfxDur, variations }, prompt: sfxPrompt, requirePrompt: true, extraValid: true, inputs: [] };
      case 'dub':
        return {
          params: { duration: dubDuration, sourceLang: srcLang, targetLang: dstLang, lipSync: dubKind === 'video' && lipSync, keepBackground: keepBg, media: dubKind },
          prompt: `${t('dub.title')}: ${langLabel(srcLang)} → ${langLabel(dstLang)}`, requirePrompt: false, extraValid: srcLang !== dstLang, inputs: dubMedia ? [toInput(dubMedia, 'dub-source')] : [],
        };
    }
  }, [tab, ttsModel, script, voice, lang, speed, pitch, stability, cloneScript, voiceName, consent, sample, musicDur, genre, mood, instrumental, musicPrompt, sfxDur, variations, sfxPrompt, dubDuration, srcLang, dstLang, dubKind, lipSync, keepBg, dubMedia]); // eslint-disable-line react-hooks/exhaustive-deps

  const g = useStudioGenerate({ tool: toolOf[tab], params: cfg.params, prompt: cfg.prompt, requirePrompt: cfg.requirePrompt, extraValid: cfg.extraValid, inputs: cfg.inputs, requireInputs: tab === 'clone' || tab === 'dub' ? 1 : 0 });

  // ElevenLabs monthly credits used up: audio models pause by themselves (the server also refuses, no ✦ held)
  const tStudio = useTranslations('studio');
  const audioNotice = useCatalog().data?.notices?.audio;
  const audioPausedNow = !!audioNotice?.paused && (tab === 'tts' || tab === 'music' || tab === 'sfx');
  const pausedDate = audioNotice?.resetAt ? new Date(audioNotice.resetAt).toLocaleDateString(locale, { day: 'numeric', month: 'long' }) : null;

  // explain why Generate is disabled (clone consent is the important one)
  let blocker: string | null = null;
  if (tab === 'clone') {
    if (!sample) blocker = t('clone.needSample');
    else if (!voiceName.trim()) blocker = t('clone.needName');
    else if (!consent) blocker = t('clone.needConsent');
    else if (!cloneScript.trim()) blocker = t('clone.needScript');
  } else if (tab === 'dub') {
    if (!dubMedia) blocker = t('dub.needMedia');
    else if (srcLang === dstLang) blocker = t('dub.sameLang');
  } else if (!cfg.prompt.trim()) blocker = t(`${tab}.needPrompt`);

  const langOptions = speechLangs.map((l) => ({ value: l, label: t(`lang.${l}`) }));

  const panels: Record<AudioTab, React.ReactNode> = {
    tts: (
      <>
        <SettingGroup label={t('tts.script')}>
          <Textarea value={script} onChange={(e) => setScript(e.target.value.slice(0, 5000))} rows={6} placeholder={t('tts.placeholder')} aria-label={t('tts.script')} dir="auto" data-testid="tts-script" />
          <div className="mt-1.5 flex items-center justify-between t-caption text-text-muted">
            <button type="button" className="hover:text-text" onClick={() => setScript(t('tts.sampleScript'))}>{t('tts.useSample')}</button>
            <span className="font-mono tabular-nums" dir="ltr" data-testid="tts-chars">{script.length}/5000</span>
          </div>
        </SettingGroup>
        <SettingGroup label={t('tts.model')}>
          <Segmented
            ariaLabel={t('tts.model')}
            value={ttsModel}
            onChange={setTtsModel}
            options={[
              { value: 'eleven-flash-v2-5', label: t('tts.modelFlash'), title: t('tts.modelFlashHint') },
              { value: 'eleven-v3', label: t('tts.modelV3'), title: t('tts.modelV3Hint') },
            ]}
            data-testid="tts-model"
          />
        </SettingGroup>
        <SettingGroup label={t('tts.voice')}>
          <VoiceLibrary value={voice.id} onChange={(v) => { setVoice(v); setLang(dialectLang[v.dialect]); }} />
        </SettingGroup>
        <SettingGroup label={t('tts.language')}>
          <Select ariaLabel={t('tts.language')} value={lang} onValueChange={setLang} options={langOptions} />
        </SettingGroup>
        <SettingGroup label={t('tts.tuning')}>
          <SliderRow label={t('tts.speed')} value={speed} display={`${speed.toFixed(2)}×`} min={0.5} max={2} step={0.05} onChange={setSpeed} />
          <SliderRow label={t('tts.pitch')} value={pitch} display={`${pitch > 0 ? '+' : ''}${pitch}`} min={-10} max={10} step={1} onChange={setPitch} />
          <SliderRow label={t('tts.stability')} value={stability} display={`${stability}%`} min={0} max={100} step={5} onChange={setStability} hint={t('tts.stabilityHint')} />
        </SettingGroup>
      </>
    ),
    clone: (
      <>
        <div className="flex gap-2.5 rounded-md border border-line bg-surface-2 p-3 t-caption text-text-muted">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" />
          <p>{t('clone.policy')}</p>
        </div>
        <SettingGroup label={t('clone.sample')} hint={t('clone.sampleHint')}>
          <Recorder onDone={setSample} disabled={!!sample} />
          <div className="my-2 text-center t-caption text-text-muted">{t('clone.or')}</div>
          <SourcePicker value={sample} onChange={setSample} kind="audio" testId="clone-sample" />
          {sample ? <WaveformPlayer className="mt-3" src={sample.url} seed={sample.id} duration={sample.durationSec} size="sm" /> : null}
        </SettingGroup>
        <SettingGroup label={t('clone.name')}>
          <Input value={voiceName} onChange={(e) => setVoiceName(e.target.value.slice(0, 40))} placeholder={t('clone.namePlaceholder')} aria-label={t('clone.name')} data-testid="clone-name" />
        </SettingGroup>
        <SettingGroup label={t('clone.script')}>
          <Textarea value={cloneScript} onChange={(e) => setCloneScript(e.target.value.slice(0, 5000))} rows={4} placeholder={t('clone.scriptPlaceholder')} aria-label={t('clone.script')} dir="auto" data-testid="clone-script" />
          <div className="mt-1 text-end t-caption font-mono text-text-muted" dir="ltr">{cloneScript.length}/5000</div>
        </SettingGroup>
        <label className={cn('flex cursor-pointer items-start gap-3 rounded-md border p-3', consent ? 'border-text/50 bg-surface-2' : 'border-line bg-surface-2')} data-testid="clone-consent-row">
          <Checkbox checked={consent} onCheckedChange={(v) => setConsent(v === true)} className="mt-0.5" aria-describedby="consent-desc" data-testid="clone-consent" />
          <span>
            <span className="block t-label text-text">{t('clone.consent')}</span>
            <span id="consent-desc" className="mt-0.5 block t-caption text-text-muted">{t('clone.consentHint')}</span>
          </span>
        </label>
      </>
    ),
    music: (
      <>
        <SettingGroup label={t('music.prompt')}>
          <PromptBox value={musicPrompt} onChange={setMusicPrompt} kind="music" minRows={3} maxLength={800} placeholder={t('music.placeholder')} ariaLabel={t('music.prompt')} />
        </SettingGroup>
        <SettingGroup label={t('music.genre')}>
          <ChipGroup value={genre} onChange={setGenre} options={genres.map((x) => ({ value: x, label: t(`genre.${x}`) }))} label={t('music.genre')} testId="genre-chips" />
        </SettingGroup>
        <SettingGroup label={t('music.mood')}>
          <ChipGroup value={mood} onChange={setMood} options={moods.map((x) => ({ value: x, label: t(`mood.${x}`) }))} label={t('music.mood')} />
        </SettingGroup>
        <SettingGroup label={t('music.duration')} action={<span className="t-caption font-mono text-text" dir="ltr">{fmtClock(musicDur)}</span>}>
          <Slider min={5} max={180} step={5} value={[musicDur]} onValueChange={([v]) => setMusicDur(v)} aria-label={t('music.duration')} data-testid="music-duration" />
          <div className="mt-1 flex justify-between t-caption font-mono text-text-muted" dir="ltr"><span>0:05</span><span>3:00</span></div>
          <div className="mt-2"><SettingRow label={t('music.instrumental')} hint={t(instrumental ? 'music.instrumentalOn' : 'music.instrumentalOff')}><Switch checked={instrumental} onCheckedChange={setInstrumental} aria-label={t('music.instrumental')} /></SettingRow></div>
        </SettingGroup>
      </>
    ),
    sfx: (
      <>
        <SettingGroup label={t('sfx.prompt')}>
          <PromptBox value={sfxPrompt} onChange={setSfxPrompt} kind="sfx" seconds={sfxDur} onSuggestMusic={() => { setMusicPrompt(sfxPrompt); setTab('music'); }} minRows={2} maxLength={400} placeholder={t('sfx.placeholder')} ariaLabel={t('sfx.prompt')} />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {sfxIdeas.map((x) => (
              <button key={x} type="button" onClick={() => setSfxPrompt(t(`sfxIdea.${x}`))} className="h-8 rounded-sm bg-surface-3 px-2.5 t-caption text-text-muted hover:text-text">{t(`sfxIdea.${x}`)}</button>
            ))}
          </div>
        </SettingGroup>
        <SettingGroup label={t('sfx.duration')} action={<span className="t-caption font-mono text-text" dir="ltr">{sfxDur}s</span>}>
          <Slider min={1} max={10} step={1} value={[sfxDur]} onValueChange={([v]) => setSfxDur(v)} aria-label={t('sfx.duration')} />
        </SettingGroup>
        <SettingGroup label={t('sfx.variations')} hint={t('sfx.variationsHint')}>
          <OptionChips value={variations} onChange={setVariations} options={[1, 2, 3, 4]} ariaLabel={t('sfx.variations')} />
        </SettingGroup>
      </>
    ),
    dub: (
      <>
        <SettingGroup label={t('dub.media')} hint={dubMedia?.durationSec ? t('dub.durationHint', { d: fmtClock(dubDuration) }) : t('dub.mediaHint')}>
          {DUB_AUDIO_READY ? (
            <Segmented size="sm" value={dubKind} onChange={(v) => { setDubKind(v); setDubMedia(null); }} ariaLabel={t('dub.mediaType')} className="mb-2.5 flex w-full [&>button]:flex-1"
              options={[{ value: 'video', label: t('dub.video') }, { value: 'audio', label: t('dub.audio') }]} />
          ) : null}
          <SourcePicker value={dubMedia} onChange={setDubMedia} kind={dubKind} testId="dub-source" samples={dubKind === 'video' ? talkingSamples() : undefined} />
          {voiceGuardOn && dubMedia && dubIsShort(dubMedia.durationSec ?? 0) ? (
            <p role="note" data-testid="dub-short-note" className="mt-2.5 flex gap-2 rounded-md border border-line bg-surface-2 p-3 t-caption text-text">
              <Info className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
              <span>{t('dub.shortNote', { s: DUB_SHORT_SEC })}</span>
            </p>
          ) : null}
        </SettingGroup>
        <SettingGroup label={t('dub.languages')}>
          <div className="flex items-end gap-2">
            <div className="min-w-0 flex-1">
              <div className="mb-1 t-caption text-text-muted">{t('dub.from')}</div>
              <Select ariaLabel={t('dub.from')} value={srcLang} onValueChange={setSrcLang} options={[{ value: 'auto', label: t('lang.auto') }, ...langOptions]} />
            </div>
            <button type="button" onClick={() => { if (srcLang !== 'auto') { setSrcLang(dstLang); setDstLang(srcLang); } else toast.message(t('dub.swapAuto')); }}
              className="grid size-10 shrink-0 place-items-center rounded-md text-text-muted hover:bg-surface-3 hover:text-text" aria-label={t('dub.swap')}>
              <ArrowLeftRight className="size-4" />
            </button>
            <div className="min-w-0 flex-1">
              <div className="mb-1 t-caption text-text-muted">{t('dub.to')}</div>
              <Select ariaLabel={t('dub.to')} value={dstLang} onValueChange={setDstLang} options={langOptions} />
            </div>
          </div>
        </SettingGroup>
        <SettingGroup>
          {DUB_LIPSYNC_READY && dubKind === 'video' && <SettingRow label={t('dub.lipSync')} hint={t('dub.lipSyncHint')}><Switch checked={lipSync} aria-label={t('dub.lipSync')} data-testid="dub-lipsync" /></SettingRow>}
          <SettingRow label={t('dub.keepBg')} hint={t('dub.keepBgHint')}><Switch checked={keepBg} onCheckedChange={setKeepBg} aria-label={t('dub.keepBg')} /></SettingRow>
        </SettingGroup>
      </>
    ),
  };

  const summary = tab === 'tts' ? `${t('tabs.tts')} · ${l10n(voice.name, locale)}` : tab === 'music' ? `${t(`genre.${genre}`)} · ${fmtClock(musicDur)}` : tab === 'sfx' ? `${t('tabs.sfx')} · ${sfxDur}s ×${variations}` : tab === 'dub' ? `${langLabel(srcLang)} → ${langLabel(dstLang)}` : t('tabs.clone');

  return (
    <StudioLayout
      header={<PillTabs value={tab} onChange={setTab} className="[&>button]:min-w-0 [&>button]:shrink [&>button]:px-1" items={audioTabs.map((x) => ({ value: x, label: <span data-testid={`audio-tab-${x}`} title={t(`tool.${x}`)}>{t(`tabs.${x}`)}</span> }))} />}
      panel={<div key={tab} className="[&>*+*]:mt-3">{panels[tab]}</div>}
      footer={
        <div className="space-y-2">
          {audioPausedNow ? (
            <div role="status" className="rounded-md border border-line bg-surface-2 p-3 text-center" data-testid="audio-paused">
              <p className="t-label text-text">{tStudio('audioPaused.title')}</p>
              <p className="mt-1 t-caption text-text-muted">{pausedDate ? tStudio('audioPaused.bodyDate', { date: pausedDate }) : tStudio('audioPaused.body')}</p>
            </div>
          ) : blocker ? <p className="text-center t-caption text-text-muted" data-testid="audio-blocker">{blocker}</p> : null}
          <GenerateButton {...g.buttonProps} testId="audio-generate" />
        </div>
      }
      mobileSummary={<span>{summary}</span>}
      results={
        <div className="space-y-6 p-3 lg:p-0">
          <header className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h1 className="t-display-m">{t('title')}</h1>
              <p className="mt-1 t-body text-text-muted">{t(`intro.${tab}`)}</p>
            </div>
            <SongsLink />
          </header>
          <LatestAudio active={g.active} />
          {tab === 'dub' && dubExampleOn ? <DubExample /> : null}
          <ResultsPanel
            filters={{ toolPrefix: 'audio.' }}
            actions={audioActions}
            communityKind="audio"
            how={[1, 2, 3].map((i) => ({ title: t(`how.${tab}.${i}.title`), body: t(`how.${tab}.${i}.body`) }))}
          />
        </div>
      }
    />
  );
}

function fmtClock(s: number) {
  return `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
}

function SliderRow({ label, value, display, min, max, step, onChange, hint }: { label: string; value: number; display: string; min: number; max: number; step: number; onChange: (v: number) => void; hint?: string }) {
  return (
    <div className="py-1.5">
      <div className="mb-1 flex items-center justify-between t-caption"><span className="text-text">{label}</span><span className="font-mono text-text-muted" dir="ltr">{display}</span></div>
      <Slider min={min} max={max} step={step} value={[value]} onValueChange={([v]) => onChange(v)} aria-label={label} />
      {hint ? <p className="mt-1 t-caption text-text-muted">{hint}</p> : null}
    </div>
  );
}

function ChipGroup({ value, onChange, options, label, testId }: { value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; label: string; testId?: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5" data-testid={testId}>
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={o.value === value} onClick={() => onChange(o.value)}
          className={cn('h-8 rounded-sm px-2.5 t-caption transition-colors', o.value === value ? 'bg-surface-3 text-text ring-1 ring-text/40' : 'text-text-muted hover:bg-surface-3 hover:text-text')}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Mock recorder: timer + live level bars, produces a demo voice sample (no microphone access in the demo). */
function Recorder({ onDone, disabled }: { onDone: (r: RefItem) => void; disabled?: boolean }) {
  const t = useTranslations('audio');
  const [rec, setRec] = React.useState(false);
  const [sec, setSec] = React.useState(0);
  const [lv, setLv] = React.useState<number[]>(Array(16).fill(0.15));
  React.useEffect(() => {
    if (!rec) return;
    const a = setInterval(() => setSec((s) => s + 1), 1000);
    const b = setInterval(() => setLv(Array.from({ length: 16 }, () => 0.15 + Math.random() * 0.85)), 120);
    return () => { clearInterval(a); clearInterval(b); };
  }, [rec]);
  const stop = () => {
    setRec(false);
    if (sec < 3) { toast.error(t('clone.tooShort')); setSec(0); return; }
    const a = pickAudio('voice', 'rec');
    onDone({ id: `rec-${Date.now()}`, url: a.file, kind: 'audio', name: t('clone.recordingName', { d: fmtClock(sec) }), durationSec: sec });
    setSec(0);
    toast.success(t('clone.recorded'));
  };
  return (
    <div className="flex items-center gap-3 rounded-md border border-line bg-surface-3 p-2.5">
      <button type="button" disabled={disabled && !rec} onClick={() => (rec ? stop() : (setSec(0), setRec(true)))}
        className={cn('inline-flex h-10 shrink-0 items-center gap-2 rounded-md px-3 t-label disabled:opacity-40', rec ? 'bg-text text-ink' : 'bg-surface-2 text-text hover:bg-surface-1')}
        aria-pressed={rec} data-testid="clone-record">
        {rec ? <Square className="size-3.5 fill-current" /> : <Circle className="size-3.5 fill-current text-danger" />}
        {rec ? t('clone.stop') : t('clone.record')}
      </button>
      <div className="flex h-8 min-w-0 flex-1 items-center gap-[3px]" aria-hidden dir="ltr">
        {lv.map((h, i) => <span key={i} className={cn('flex-1 rounded-full transition-[height] duration-100', rec ? 'bg-text' : 'bg-text-muted/30')} style={{ height: `${(rec ? h : 0.15) * 100}%` }} />)}
      </div>
      <span className="w-10 shrink-0 text-end font-mono t-caption text-text-muted" dir="ltr" aria-live="polite">{fmtClock(sec)}</span>
    </div>
  );
}

/** Latest finished audio (waveform players) + live progress of the job this studio started. */
function LatestAudio({ active }: { active: Generation | null }) {
  const t = useTranslations('audio');
  const locale = useLocale();
  const list = useGenerations({ limit: 60, toolPrefix: 'audio.' });
  const latest = list.data?.items.find((x) => x.status === 'succeeded' && x.outputs.length > 0);
  if (!active && !latest) return null;
  return (
    <section className="rounded-lg border border-line bg-surface-1 p-3 md:p-4" aria-label={t('latest')} data-testid="audio-latest">
      {active ? (
        <div className="mb-4 rounded-md bg-surface-2 p-3" data-testid="audio-progress">
          <div className="mb-2 flex items-center justify-between t-caption"><span className="text-text">{t(`tool.${active.tool.split('.')[1]}`)}</span><StatusLine g={active} /></div>
          <Progress value={active.progress} />
        </div>
      ) : null}
      {latest ? (
        <>
          <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="t-caption text-text-muted">{t('latest')} · {t(`tool.${latest.tool.split('.')[1]}`)} · {fmtRelative(latest.createdAt, locale)}</div>
              <p className="mt-0.5 line-clamp-2 t-label text-text [overflow-wrap:anywhere]" dir="auto">{latest.prompt || '—'}</p>
              <p className="t-caption text-text-muted">{genCaption(latest)}</p>
            </div>
            <ResultActions g={latest} actions={audioActions} />
          </div>
          <div className="space-y-3">
            {latest.outputs.map((o, i) => (
              <div key={o.id} className="flex items-center gap-3">
                {latest.outputs.length > 1 ? <span className="w-5 shrink-0 font-mono t-caption text-text-muted">{i + 1}</span> : null}
                <WaveformPlayer src={o.url} seed={o.id} duration={o.durationSec} className="min-w-0 flex-1" testId={`latest-player-${i}`} />
                {o.durationSec ? <span className="sr-only">{fmtDuration(o.durationSec)}</span> : null}
              </div>
            ))}
          </div>
        </>
      ) : null}
    </section>
  );
}

/** Entry to the songs studio — new, appended at the header's end; only while `studio.songs` is on. */
function SongsLink() {
  const on = useFeature('studio.songs');
  const t = useTranslations('songs');
  if (!on) return null;
  return <Link href="/app/songs" className="rounded-md border border-line px-3 py-1.5 t-label text-text hover:bg-surface-2" data-testid="audio-songs-link">{t('openStudio')}</Link>;
}

