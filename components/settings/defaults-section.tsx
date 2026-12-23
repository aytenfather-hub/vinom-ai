'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { Lock } from 'lucide-react';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Field } from '@/components/ui/input';
import { Segmented, Select, Switch } from '@/components/ui/controls';
import { modelsByKind } from '@/lib/catalog/models';
import { useMe } from '@/lib/api/hooks';
import { useSettings, useUpdatePreferences } from '@/lib/api/settings';
import { useUi } from '@/lib/stores/ui';
import { ASPECTS, IMAGE_RESOLUTIONS, VIDEO_RESOLUTIONS, preferencesPatchSchema } from './schemas';
import { SaveBar, SectionHeader, SectionSkeleton, SettingRow, SettingsCard, useSaver, useSettingsForm, useUnsavedGuard } from './kit';
import { usePaymentsLive } from '@/lib/use-payments';

const defaultsSchema = preferencesPatchSchema.shape.defaults.unwrap();
type DefaultsForm = z.infer<typeof defaultsSchema>;

export function DefaultsSection() {
  const canPay = usePaymentsLive();
  const t = useTranslations('settings');
  const save = useSaver();
  const openModal = useUi((s) => s.openModal);
  const { data: me } = useMe();
  const { data: settings } = useSettings();
  const update = useUpdatePreferences();
  const source = React.useMemo<DefaultsForm | undefined>(() => {
    if (!me || !settings) return undefined;
    const d = me.preferences.defaults;
    const pick = <T extends readonly string[]>(list: T, v: string, fb: T[number]) => ((list as readonly string[]).includes(v) ? v : fb) as T[number];
    return {
      imageModel: d.imageModel, videoModel: d.videoModel, imageResolution: settings.imageResolution,
      resolution: pick(VIDEO_RESOLUTIONS, d.resolution, '720p'), aspectRatio: pick(ASPECTS, d.aspectRatio, '16:9'), resultsCount: settings.resultsCount,
      autoEnhance: d.autoEnhance, soundOn: d.soundOn, autoPublish: d.autoPublish, watermark: me.plan.watermark ? true : d.watermark,
    };
  }, [me, settings]);
  const form = useSettingsForm<DefaultsForm>(source, defaultsSchema);
  const guard = useUnsavedGuard(form.dirty);
  if (!me || !form.values) return <><SectionHeader title={t('nav.defaults')} description={t('defaults.subtitle')} /><SectionSkeleton /></>;
  const v = form.values;
  const has4k = me.plan.maxResolution === '4K';
  const watermarkLocked = me.plan.watermark;
  const imageModels = modelsByKind('image').map((m) => ({ value: m.slug, label: m.name }));
  const videoModels = modelsByKind('video').map((m) => ({ value: m.slug, label: m.name }));
  const lockLabel = (r: string) => (r === '4K' && !has4k ? <><Lock className="size-3" />{r}</> : r);

  const onSave = async () => {
    const data = form.validate();
    if (!data) return;
    const r = await save(() => update.mutateAsync({ defaults: data }), { success: t('defaults.saved') });
    if (r) form.commit(data);
  };

  return (
    <div className="flex flex-col gap-4">
      <SectionHeader title={t('nav.defaults')} description={t('defaults.subtitle')} />

      <SettingsCard title={t('defaults.models')} description={t('defaults.modelsHint')}>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label={t('defaults.imageModel')}>
            <Select ariaLabel={t('defaults.imageModel')} value={v.imageModel} onValueChange={(x) => form.set('imageModel', x)} options={imageModels} />
          </Field>
          <Field label={t('defaults.videoModel')}>
            <Select ariaLabel={t('defaults.videoModel')} value={v.videoModel} onValueChange={(x) => form.set('videoModel', x)} options={videoModels} />
          </Field>
        </div>
      </SettingsCard>

      <SettingsCard title={t('defaults.output')}>
        <div className="flex flex-col gap-4">
          <Field label={t('defaults.aspect')}>
            <Segmented value={v.aspectRatio} onChange={(x) => form.set('aspectRatio', x)} ariaLabel={t('defaults.aspect')} options={ASPECTS.map((a) => ({ value: a, label: <span dir="ltr">{a}</span> }))} className="self-start" />
          </Field>
          <Field label={t('defaults.imageResolution')} hint={!has4k ? t('defaults.fourKHint') : undefined}>
            <Segmented value={v.imageResolution} onChange={(x) => form.set('imageResolution', x)} ariaLabel={t('defaults.imageResolution')} options={IMAGE_RESOLUTIONS.map((r) => ({ value: r, label: lockLabel(r), disabled: r === '4K' && !has4k }))} className="self-start" />
          </Field>
          <Field label={t('defaults.videoResolution')}>
            <Segmented value={v.resolution} onChange={(x) => form.set('resolution', x)} ariaLabel={t('defaults.videoResolution')} options={VIDEO_RESOLUTIONS.map((r) => ({ value: r, label: lockLabel(r), disabled: r === '4K' && !has4k }))} className="self-start" />
          </Field>
          <Field label={t('defaults.results')} hint={t('defaults.resultsHint')}>
            <Segmented<number> value={v.resultsCount} onChange={(x) => form.set('resultsCount', x)} ariaLabel={t('defaults.results')} options={[1, 2, 3, 4].map((n) => ({ value: n, label: <span className="font-mono">{n}</span> }))} className="self-start" />
          </Field>
        </div>
      </SettingsCard>

      <SettingsCard title={t('defaults.behaviour')}>
        <SettingRow label={t('defaults.autoEnhance')} description={t('defaults.autoEnhanceHint')} htmlFor="df-enh">
          <Switch id="df-enh" checked={v.autoEnhance} onCheckedChange={(c) => form.set('autoEnhance', c)} data-testid="default-autoenhance" />
        </SettingRow>
        <SettingRow label={t('defaults.sound')} description={t('defaults.soundHint')} htmlFor="df-sound">
          <Switch id="df-sound" checked={v.soundOn} onCheckedChange={(c) => form.set('soundOn', c)} />
        </SettingRow>
        <SettingRow label={t('defaults.publish')} description={t('defaults.publishHint')} htmlFor="df-pub">
          <Switch id="df-pub" checked={v.autoPublish} onCheckedChange={(c) => form.set('autoPublish', c)} data-testid="default-publish" />
        </SettingRow>
        <SettingRow
          label={<span className="inline-flex items-center gap-2">{t('defaults.watermark')}{watermarkLocked ? <Badge variant="pro">{t('defaults.paidOnly')}</Badge> : null}</span>}
          description={watermarkLocked ? t('defaults.watermarkLocked') : t('defaults.watermarkHint')}
          htmlFor="df-wm"
          stack
        >
          <div className="flex items-center gap-2">
            {watermarkLocked && canPay ? <Button size="sm" variant="outline" onClick={() => openModal('upgrade', { reason: 'feature_locked' })} data-testid="watermark-upgrade">{t('defaults.removeWatermark')}</Button> : null}
            <Switch id="df-wm" checked={v.watermark} disabled={watermarkLocked} onCheckedChange={(c) => form.set('watermark', c)} data-testid="default-watermark" />
          </div>
        </SettingRow>
      </SettingsCard>

      <SaveBar dirty={form.dirty} saving={update.isPending} onSave={onSave} onDiscard={form.reset} />
      {guard}
    </div>
  );
}
