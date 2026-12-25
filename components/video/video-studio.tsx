'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Clapperboard, PersonStanding, Wand2 } from 'lucide-react';
import { StudioLayout } from '@/components/studio/studio-layout';
import { PillTabs } from '@/components/ui/tabs';
import { useStudioGenerate } from '@/components/studio/use-generate';
import { ResultsPanel } from '@/components/studio/results-panel';
import { videoActions } from '@/components/studio/result-card';
import type { MentionItem } from '@/components/studio/prompt-box';
import type { RefItem } from '@/components/studio/reference-uploader';
import { StudioFooter } from '@/components/image/studio-footer';
import { useMe } from '@/lib/api/hooks';
import { useFeature, useFlags } from '@/lib/api/catalog';
import { notReady } from '@/config/availability';
import { isRealData } from '@/lib/env';
import { useUi } from '@/lib/stores/ui';
import { getModel } from '@/lib/catalog/models';
import { getPreset } from '@/lib/catalog/presets';
import { l10n } from '@/lib/utils';
import { CreatePanel, isCreateModel, normalizeCreate } from './create-panel';
import { EditPanel, editProblem, isEditModel, LIPSYNC_MODEL } from './edit-panel';
import { MotionPanel } from './motion-panel';
import {
  EDIT_OPS, RES_RANK, clamp, inputUrl, useMentionCharacters, useVideoDuration,
  type CreateState, type EditOp, type EditState, type MotionState, type VideoRes, type VideoTab,
} from './shared';

export interface VideoStudioInit { model?: string; prompt?: string; preset?: string; start?: string; tab?: string; op?: string; src?: string; ar?: string; res?: string; dur?: string }

const DEFAULT_MODEL = 'seedance-1-lite';
const TABS: VideoTab[] = ['create', 'edit', 'motion'];

export function VideoStudio({ init }: { init: VideoStudioInit }) {
  const t = useTranslations('video');
  const locale = useLocale();
  const { data: me } = useMe();
  const openModal = useUi((s) => s.openModal);
  const planRank = RES_RANK[me?.plan.maxResolution ?? '720p'] ?? 1;
  const realLipsync = useFeature('studio.lipsync');
  // Edit Video's operations other than lip sync do not run for real yet: hidden until `ready.video_edit` is on
  const flags = useFlags();
  const flagsKnown = flags !== undefined || !isRealData();
  const editOps = React.useMemo<EditOp[]>(() => (notReady('edit-video', flags) ? (realLipsync ? ['lipsync'] : []) : EDIT_OPS), [flags, realLipsync]);
  const onLocked = React.useCallback(() => openModal('upgrade', { reason: 'resolution_locked' }), [openModal]);

  // ---------------------------------------------------------------- state (lifted, so switching tabs keeps settings)
  const initModel = getModel(init.model ?? '');
  const [tab, setTabState] = React.useState<VideoTab>(() => {
    if (TABS.includes(init.tab as VideoTab)) return init.tab as VideoTab;
    if (init.src || init.op) return 'edit';
    if (initModel?.slug === 'wan-animate') return 'motion';
    return 'create';
  });
  const setTab = (v: VideoTab) => {
    setTabState(v);
    const url = new URL(window.location.href);
    url.searchParams.set('tab', v);
    window.history.replaceState(window.history.state, '', url);
  };

  const preset0 = init.preset && getPreset(init.preset)?.kind === 'video' ? getPreset(init.preset)! : undefined;
  const [create, setCreate] = React.useState<CreateState>(() => {
    let model = initModel && isCreateModel(initModel) && !initModel.comingSoon ? initModel.slug : DEFAULT_MODEL;
    if (preset0 && !preset0.models.includes(model)) model = preset0.models[0];
    // a gallery example's settings (?ar=&res=&dur=), kept only when this model offers them
    const m0 = getModel(model);
    const dur0 = Number(init.dur);
    const duration = m0?.durations?.includes(dur0) ? dur0 : 5;
    const aspect = init.ar && m0?.aspectRatios.includes(init.ar) ? init.ar : '16:9';
    const resolution = (init.res && m0?.resolutions?.includes(init.res) ? init.res : '720p') as CreateState['resolution'];
    return {
      model, preset: preset0?.id ?? null, prompt: init.prompt?.slice(0, 2000) ?? '',
      start: init.start ? { id: 'start-param', url: init.start, kind: 'image', thumbUrl: init.start } : null, end: null,
      multiShot: false, sound: false, elements: [], duration, aspect, resolution, bitrate: 'standard',
    };
  });
  const [edit, setEdit] = React.useState<EditState>(() => ({
    model: initModel && isEditModel(initModel) ? initModel.slug : DEFAULT_MODEL,
    src: init.src ? { id: 'src-param', url: init.src, kind: 'video' } : null,
    op: EDIT_OPS.includes(init.op as EditOp) ? (init.op as EditOp) : 'extend',
    extendBy: 5, nextPrompt: tabIsEdit(init) ? init.prompt ?? '' : '', target: '', replacement: '', bgPrompt: '', bgImage: null,
    script: '', lang: locale === 'ar' ? 'ar' : 'en', voice: locale === 'ar' ? 'layla' : 'nova', voiceFile: null, fps: 30, targetRes: '1080p',
  }));
  const [motion, setMotion] = React.useState<MotionState>({ character: null, motion: null, prompt: '', duration: 5, resolution: '720p' });

  const patchCreate = React.useCallback((p: Partial<CreateState>) => setCreate((s) => ({ ...s, ...p })), []);
  const patchEdit = React.useCallback((p: Partial<EditState>) => setEdit((s) => ({ ...s, ...p })), []);
  // keep the chosen operation one the customer can use; no operation at all → no edit tab
  React.useEffect(() => { if (editOps.length && !editOps.includes(edit.op)) patchEdit({ op: editOps[0] }); }, [editOps, edit.op, patchEdit]);
  React.useEffect(() => { if (flagsKnown && !editOps.length && tab === 'edit') setTabState('create'); }, [flagsKnown, editOps, tab]);
  const patchMotion = React.useCallback((p: Partial<MotionState>) => setMotion((s) => ({ ...s, ...p })), []);

  // keep Create valid for the model / plan
  React.useEffect(() => { const p = normalizeCreate(create, planRank, RES_RANK); if (p) patchCreate(p); }, [create, planRank, patchCreate]);
  // durations for clips without metadata (?src= links, generations)
  useVideoDuration(edit.src, (sec) => setEdit((s) => (s.src ? { ...s, src: { ...s.src, durationSec: sec } } : s)));
  useVideoDuration(motion.motion, (sec) => setMotion((s) => (s.motion ? { ...s, motion: { ...s.motion, durationSec: sec }, duration: clamp(Math.round(sec), 3, 10) } : s)));
  // free plans: start motion at an allowed resolution
  React.useEffect(() => { if (me && (RES_RANK[motion.resolution] ?? 0) > planRank) patchMotion({ resolution: '720p' }); }, [me, planRank, motion.resolution, patchMotion]);
  React.useEffect(() => { if (me && (RES_RANK[edit.targetRes] ?? 0) > planRank) patchEdit({ targetRes: planRank >= 2 ? '1080p' : '720p' }); }, [me, planRank, edit.targetRes, patchEdit]);

  // ---------------------------------------------------------------- @ mentions: ready characters + added elements
  const chars = useMentionCharacters();
  const mentions: MentionItem[] = React.useMemo(() => [
    ...(chars.data ?? []).map((c) => ({ handle: c.handle, label: c.name, thumb: c.coverUrl, kind: 'character' as const })),
    ...create.elements.map((e, i) => ({ handle: `element${i + 1}`, label: t('create.elementN', { n: i + 1 }), thumb: e.thumbUrl ?? e.url, kind: 'element' as const })),
  ], [chars.data, create.elements, t]);

  // ---------------------------------------------------------------- per-tab request
  const lockedFor = (list: string[]) => list.filter((r) => (RES_RANK[r] ?? 0) > planRank);
  const cm = getModel(create.model);
  const req = React.useMemo(() => {
    if (tab === 'create') {
      const inputs = [
        ...(create.start ? [{ kind: 'image' as const, url: inputUrl(create.start), label: 'start' }] : []),
        ...(create.end ? [{ kind: 'image' as const, url: inputUrl(create.end), label: 'end' }] : []),
        ...create.elements.map((e, i) => ({ kind: 'image' as const, url: inputUrl(e), label: `element${i + 1}` })),
      ];
      return {
        tool: 'video.create',
        params: {
          model: create.model, duration: create.duration, resolution: create.resolution, aspectRatio: create.aspect,
          sound: create.sound, multiShot: create.multiShot, bitrate: create.bitrate, ...(create.preset ? { preset: create.preset } : {}),
        },
        prompt: create.prompt,
        inputs,
        requirePrompt: !create.preset && !create.start,
        requireInputs: 0,
        extraValid: true,
      };
    }
    if (tab === 'edit') {
      const e = edit;
      const clipSec = clamp(Math.round(e.src?.durationSec ?? 5), 1, 10);
      if (e.op === 'lipsync' && realLipsync) {
        // real lip-sync: the clip + a voice file from the library; the server measures the clip and sets the price
        return {
          tool: 'video.lipsync',
          params: { model: LIPSYNC_MODEL, duration: clipSec },
          prompt: '',
          inputs: [
            ...(e.src ? [{ kind: 'video' as const, url: inputUrl(e.src), label: 'source' }] : []),
            ...(e.voiceFile ? [{ kind: 'audio' as const, url: inputUrl(e.voiceFile) }] : []),
          ],
          requirePrompt: false,
          requireInputs: 2,
          extraValid: !editProblem(e, true),
        };
      }
      const opParams: Record<string, unknown> =
        e.op === 'extend' ? { extendBy: e.extendBy } : e.op === 'fps' ? { fps: e.fps } : e.op === 'voice' ? { voice: e.voice } : e.op === 'lipsync' ? { voice: e.voice, language: e.lang } : {};
      const prompt =
        e.op === 'extend' ? e.nextPrompt : e.op === 'replace' ? (e.target && e.replacement ? `${e.target} → ${e.replacement}` : '') : e.op === 'background' ? e.bgPrompt : e.op === 'lipsync' ? e.script : '';
      return {
        tool: 'video.edit',
        params: { model: e.model, operation: e.op, duration: e.op === 'extend' ? e.extendBy : clipSec, resolution: e.op === 'resolution' ? e.targetRes : '720p', ...opParams },
        prompt,
        inputs: [
          ...(e.src ? [{ kind: 'video' as const, url: inputUrl(e.src), label: 'source' }] : []),
          ...(e.op === 'background' && e.bgImage ? [{ kind: 'image' as const, url: inputUrl(e.bgImage), label: 'background' }] : []),
        ],
        requirePrompt: false,
        requireInputs: 1,
        extraValid: !editProblem(e),
      };
    }
    return {
      tool: 'video.motion',
      params: { model: 'wan-animate', duration: motion.duration, resolution: motion.resolution },
      prompt: motion.prompt,
      inputs: [
        ...(motion.character ? [{ kind: 'image' as const, url: inputUrl(motion.character), label: 'character' }] : []),
        ...(motion.motion ? [{ kind: 'video' as const, url: inputUrl(motion.motion), label: 'motion' }] : []),
      ],
      requirePrompt: false,
      requireInputs: 2,
      extraValid: true,
    };
  }, [tab, create, edit, motion, realLipsync]);

  const g = useStudioGenerate(req);

  // ---------------------------------------------------------------- layout
  const header = (
    <PillTabs
      value={tab}
      onChange={setTab}
      items={[
        { value: 'create', label: t('tabs.create'), icon: <Clapperboard /> },
        ...(editOps.length ? [{ value: 'edit' as const, label: editOps.length === 1 ? t(`ops.${editOps[0]}.label`) : t('tabs.edit'), icon: <Wand2 /> }] : []),
        { value: 'motion', label: t('tabs.motion'), icon: <PersonStanding /> },
      ]}
    />
  );

  const presetName = create.preset ? l10n(getPreset(create.preset)?.name, locale) : null;
  const summary =
    tab === 'create' ? [cm?.name, `${create.duration}s`, create.aspect === 'auto' ? t('auto') : create.aspect, create.resolution, presetName].filter(Boolean).join(' · ')
    : tab === 'edit' ? [t(`ops.${edit.op}.label`), getModel(edit.op === 'lipsync' && realLipsync ? LIPSYNC_MODEL : edit.model)?.name].join(' · ')
    : ['Mimic', `${motion.duration}s`, motion.resolution].join(' · ');

  const problem = tab === 'edit' ? editProblem(edit, realLipsync) : null;
  const panel = (
    <div className="[&>*+*]:mt-3" data-testid={`video-panel-${tab}`}>
      {tab === 'create' && <CreatePanel s={create} set={patchCreate} mentions={mentions} lockedRes={lockedFor(cm?.resolutions ?? []) as VideoRes[]} onLocked={onLocked} />}
      {tab === 'edit' && <EditPanel s={edit} set={patchEdit} lockedRes={lockedFor(['720p', '1080p', '4K'])} onLocked={onLocked} realLipsync={realLipsync} ops={editOps} />}
      {tab === 'motion' && <MotionPanel s={motion} set={patchMotion} lockedRes={lockedFor(['720p', '1080p'])} onLocked={onLocked} />}
    </div>
  );

  const footer = (
    <div className="flex flex-col gap-2">
      {problem && problem !== 'edit.needClip' ? <p className="t-caption text-text-muted" data-testid="edit-problem">{t(problem as 'edit.needClip')}</p> : null}
      <StudioFooter
        buttonProps={g.buttonProps}
        kind="video"
        mentions={mentions}
        builder={tab === 'create'}
        {...(tab === 'create' ? { prompt: create.prompt, onPrompt: (v: string) => patchCreate({ prompt: v }) } : tab === 'motion' ? { prompt: motion.prompt, onPrompt: (v: string) => patchMotion({ prompt: v }) } : {})}
      />
    </div>
  );

  return (
    <>
      <h1 className="sr-only">{t('title')}</h1>
      <StudioLayout
        header={header}
        panel={panel}
        footer={footer}
        mobileSummary={summary}
        results={
          <div className="px-3 pt-3 lg:px-0 lg:pt-0">
            <ResultsPanel
              filters={{ toolPrefix: 'video.' }}
              actions={videoActions}
              communityKind="video"
              emptyTitle={t('emptyTitle')}
              how={[1, 2, 3].map((i) => ({
                title: t(`how.${tab}.${i}.title` as 'how.create.1.title'),
                // while some edits are hidden, step 2 lists only the edits that are open
                body: tab === 'edit' && i === 2 && editOps.length < EDIT_OPS.length
                  ? t('how.edit.2.bodyOps', { ops: editOps.map((o) => t(`ops.${o}.label`)).join(t('listSep')) })
                  : t(`how.${tab}.${i}.body` as 'how.create.1.body'),
              }))}
            />
            <div className="h-28 lg:hidden" aria-hidden />
          </div>
        }
      />
    </>
  );
}

function tabIsEdit(init: VideoStudioInit) {
  return init.tab === 'edit' || !!init.src || !!init.op;
}

export type { RefItem };
