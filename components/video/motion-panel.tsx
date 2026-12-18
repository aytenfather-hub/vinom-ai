'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { PersonStanding, Clapperboard } from 'lucide-react';
import { SettingGroup } from '@/components/studio/studio-layout';
import { OptionChips } from '@/components/studio/pickers';
import { PromptBox } from '@/components/studio/prompt-box';
import { FrameSlot } from '@/components/studio/reference-uploader';
import { Slider } from '@/components/ui/controls';
import { GenArt } from '@/components/media/gen-art';
import { getModel } from '@/lib/catalog/models';
import { cn } from '@/lib/utils';
import type { MotionState } from './shared';

export function MotionPanel({ s, set, lockedRes, onLocked }: { s: MotionState; set: (patch: Partial<MotionState>) => void; lockedRes: string[]; onLocked: () => void }) {
  const t = useTranslations('video');
  const mimic = getModel('wan-animate');
  const clipSec = s.motion?.durationSec;
  return (
    <>
      <div className="flex items-center gap-3 rounded-md bg-surface-2 p-2">
        <GenArt seed={mimic?.seed ?? 'wan-animate'} className="size-11 shrink-0" />
        <div className="min-w-0">
          <span className="block t-caption text-text-muted">{t('model')}</span>
          <span className="block truncate t-label text-text">{mimic?.name ?? 'Mimic'}</span>
        </div>
      </div>

      <SettingGroup label={t('motion.inputs')} hint={t('motion.inputsHint')}>
        <div className="grid grid-cols-2 gap-2" data-testid="motion-slots">
          <Slot icon={<PersonStanding className="size-4" />} title={t('motion.character')} ready={!!s.character}>
            <FrameSlot value={s.character} onChange={(v) => set({ character: v })} label={t('motion.character')} kind="image" />
          </Slot>
          <Slot icon={<Clapperboard className="size-4" />} title={t('motion.reference')} ready={!!s.motion}>
            <FrameSlot value={s.motion} onChange={(v) => set({ motion: v, ...(v?.durationSec ? { duration: Math.max(3, Math.min(10, Math.round(v.durationSec))) } : {}) })} label={t('motion.reference')} kind="video" />
          </Slot>
        </div>
      </SettingGroup>

      <PromptBox value={s.prompt} onChange={(v) => set({ prompt: v })} kind="video" minRows={2} placeholder={t('motion.placeholder')} id="motion-prompt" />

      <SettingGroup label={t('create.duration')} action={<span className="t-credits text-text" dir="ltr">{s.duration}s</span>} hint={clipSec ? t('motion.durationFromClip', { s: clipSec.toFixed(1) }) : undefined}>
        <Slider min={3} max={10} step={1} value={[s.duration]} onValueChange={([v]) => set({ duration: v })} aria-label={t('create.duration')} />
      </SettingGroup>

      <SettingGroup label={t('resolution')} hint={lockedRes.includes('1080p') ? t('resLockedHint') : undefined}>
        <OptionChips value={s.resolution} onChange={(v) => set({ resolution: v })} options={['720p', '1080p'] as ('720p' | '1080p')[]} ariaLabel={t('resolution')} locked={lockedRes as ('720p' | '1080p')[]} onLocked={onLocked} />
      </SettingGroup>
    </>
  );
}

function Slot({ icon, title, ready, children }: { icon: React.ReactNode; title: string; ready: boolean; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <div className={cn('mb-1.5 flex items-center gap-1.5 t-caption', ready ? 'text-text' : 'text-text-muted')}>{icon}<span className="truncate">{title}</span></div>
      {children}
    </div>
  );
}
