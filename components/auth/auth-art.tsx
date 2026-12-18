'use client';
import * as React from 'react';
import { useReducedMotion } from 'motion/react';
import { useTranslations } from 'next-intl';
import { DemoTag } from '@/components/ui/badge';
import { Spark } from '@/components/ui/spark';
import { sampleImages, sampleVideos } from '@/lib/samples';
import { cn } from '@/lib/utils';

/** Desktop art panel for auth pages: a slow-drifting mosaic of sample media (procedural, royalty-free). */
export function AuthArt() {
  const t = useTranslations('auth.shell');
  const reduceUser = useReducedMotion();
  const [reduce, setReduce] = React.useState(false);
  React.useEffect(() => setReduce(!!reduceUser || document.documentElement.dataset.reduceMotion === 'true'), [reduceUser]);
  const v1 = sampleVideos.find((v) => v.ratio === '9:16') ?? sampleVideos[0];
  const v2 = sampleVideos.find((v) => v.ratio === '1:1') ?? sampleVideos[1];
  const imgs = [sampleImages.find((i) => i.ratio === '4:5'), sampleImages.find((i) => i.ratio === '1:1'), sampleImages.find((i) => i.ratio === '2:3')].filter(Boolean) as typeof sampleImages;
  const tile = 'overflow-hidden rounded-md bg-surface-2';
  return (
    <div className="relative h-full overflow-hidden rounded-lg border border-line bg-surface-1">
      <div className={cn('absolute inset-0 grid grid-cols-2 gap-3 p-3', !reduce && 'auth-drift')}>
        <div className="flex flex-col gap-3">
          <div className={tile} style={{ aspectRatio: '9 / 16' }}>
            {reduce ? <img src={v1.poster} alt="" className="size-full object-cover" /> : <video src={v1.file} poster={v1.poster} autoPlay muted loop playsInline className="size-full object-cover" aria-hidden />}
          </div>
          {imgs[1] ? <div className={tile} style={{ aspectRatio: '1 / 1' }}><img src={imgs[1].file} alt="" className="size-full object-cover" loading="lazy" /></div> : null}
        </div>
        <div className="flex flex-col gap-3 pt-16">
          {imgs[0] ? <div className={tile} style={{ aspectRatio: '4 / 5' }}><img src={imgs[0].file} alt="" className="size-full object-cover" /></div> : null}
          <div className={tile} style={{ aspectRatio: '1 / 1' }}>
            {reduce ? <img src={v2.poster} alt="" className="size-full object-cover" /> : <video src={v2.file} poster={v2.poster} autoPlay muted loop playsInline className="size-full object-cover" aria-hidden />}
          </div>
          {imgs[2] ? <div className={tile} style={{ aspectRatio: '2 / 3' }}><img src={imgs[2].file} alt="" className="size-full object-cover" loading="lazy" /></div> : null}
        </div>
      </div>
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_top,var(--ink)_8%,color-mix(in_oklab,var(--ink)_55%,transparent)_45%,transparent_75%)]" aria-hidden />
      <div className="absolute inset-x-0 bottom-0 flex flex-col gap-3 p-8">
        <DemoTag label={t('sample')} className="self-start" />
        <p className="t-display-l text-bone">{t('artTitle')}</p>
        <p className="max-w-sm t-body-l text-bone/80">{t('artBody')}</p>
        <p className="mt-2 inline-flex items-center gap-2 t-caption text-bone/70"><Spark className="text-ember" />{t('artCaption')}</p>
      </div>
      <style>{`@keyframes auth-drift{from{transform:translateY(0)}to{transform:translateY(-12%)}}.auth-drift{animation:auth-drift 28s cubic-bezier(.2,.8,.2,1) infinite alternate}`}</style>
    </div>
  );
}
