'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useReducedMotion } from 'motion/react';
import { Clapperboard, ImageIcon, Sparkles } from 'lucide-react';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge, DemoTag } from '@/components/ui/badge';
import { GenArt } from '@/components/media/gen-art';
import { Link } from '@/i18n/navigation';
import { getModel } from '@/lib/catalog/models';
import { pickImage, pickVideo } from '@/lib/samples';
import { l10n } from '@/lib/utils';
import { presetHref, type PublicPreset } from './preset-types';

const compact = (n: number, locale: string) => new Intl.NumberFormat(locale === 'ar' ? 'ar-u-nu-latn' : 'en', { notation: 'compact', maximumFractionDigits: 1 }).format(n);

export function PresetDialog({ preset, categoryLabel, onOpenChange }: { preset: PublicPreset | null; categoryLabel: string; onOpenChange: (open: boolean) => void }) {
  const t = useTranslations('presets');
  const tc = useTranslations('common');
  const locale = useLocale();
  const reduce = useReducedMotion();
  // Keep the last preset while the close animation runs.
  const [shown, setShown] = React.useState(preset);
  React.useEffect(() => { if (preset) setShown(preset); }, [preset]);
  const p = preset ?? shown;

  return (
    <Dialog open={!!preset} onOpenChange={onOpenChange}>
      <DialogContent size="lg" data-testid="preset-dialog">
        {p ? (
          <>
            <DialogBody className="grid gap-5 px-0 pb-0 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:gap-0">
              <div className="relative bg-surface-2">
                <GenArt seed={p.seed} rounded={false} className="aspect-video w-full sm:aspect-[4/5]" />
                {p.kind === 'video' ? (
                  (() => {
                    const v = pickVideo('4:5', p.seed);
                    return <video key={p.id} src={v.file} poster={v.poster} muted loop playsInline autoPlay={!reduce} controls={!!reduce} className="absolute inset-0 size-full object-cover" aria-label={t('previewOf', { name: l10n(p.name, locale) })} />;
                  })()
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={p.id} src={pickImage('4:5', p.seed).file} alt={t('previewOf', { name: l10n(p.name, locale) })} className="absolute inset-0 size-full object-cover" />
                )}
                <DemoTag label={tc('demo')} className="absolute start-3 top-3" />
              </div>
              <div className="flex flex-col gap-4 px-5 pb-5 sm:pt-6">
                <div className="flex flex-wrap items-center gap-2 pe-10">
                  <Badge variant="outline">{categoryLabel}</Badge>
                  <Badge variant="neutral" className="gap-1">
                    {p.kind === 'video' ? <Clapperboard className="size-3" /> : <ImageIcon className="size-3" />}
                    {p.kind === 'video' ? tc('video') : tc('image')}
                  </Badge>
                  {p.isNew ? <Badge variant="new">{tc('new')}</Badge> : null}
                </div>
                <DialogTitle className="t-display-m">{l10n(p.name, locale)}</DialogTitle>
                <DialogDescription className="t-body-l">{l10n(p.description, locale)}</DialogDescription>
                <p className="t-body text-text-muted">{t(`howTo.${p.kind}`)}</p>
                <div>
                  <p className="mb-2 t-label text-text-muted">{t('worksWith')}</p>
                  <ul className="flex flex-wrap gap-1.5">
                    {p.models.map((m) => <li key={m} className="rounded-sm border border-line bg-surface-2 px-2 py-1 font-mono text-[12px] text-text" dir="ltr">{getModel(m)?.name ?? m}</li>)}
                  </ul>
                </div>
                <p className="t-caption text-text-muted">{t('usedBy', { n: compact(p.popularity, locale) })}</p>
              </div>
            </DialogBody>
            <DialogFooter>
              <Button variant="ghost" onClick={() => onOpenChange(false)}>{tc('close')}</Button>
              <Button asChild variant="primary" size="lg">
                <Link href={presetHref(p)} data-testid="preset-use"><Sparkles />{t('usePreset')}</Link>
              </Button>
            </DialogFooter>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
