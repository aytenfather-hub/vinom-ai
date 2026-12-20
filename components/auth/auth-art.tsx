'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { Spark } from '@/components/ui/spark';
import { SampleImage, SampleVideo } from '@/components/media/sample-media';
import { cn } from '@/lib/utils';

/** Tiles of the art panel: real VINOM results at top quality (v2 renditions of the sample paths). */
const COL_A = [
  { kind: 'video', src: '/samples/videos/vid-02.mp4', poster: '/samples/videos/vid-02.jpg', ratio: '9 / 16' },
  { kind: 'image', src: '/samples/images/img-01.jpg', ratio: '1 / 1' },
] as const;
const COL_B = [
  { kind: 'image', src: '/samples/images/img-09.jpg', ratio: '4 / 5' },
  { kind: 'video', src: '/samples/videos/vid-03.mp4', poster: '/samples/videos/vid-03.jpg', ratio: '1 / 1' },
  { kind: 'image', src: '/samples/images/img-26.jpg', ratio: '2 / 3' },
] as const;
type Tile = (typeof COL_A)[number] | (typeof COL_B)[number];

/** Desktop art panel for auth pages: a slow-drifting mosaic of real results. */
export function AuthArt() {
  const t = useTranslations('auth.shell');
  const [drift, setDrift] = React.useState(false);
  React.useEffect(() => {
    setDrift(!window.matchMedia('(prefers-reduced-motion: reduce)').matches && document.documentElement.dataset.reduceMotion !== 'true');
  }, []);
  // a panel column is ~ a quarter of the screen
  const sizes = '(min-width: 1280px) 27vw, 25vw';
  const tile = (it: Tile, i: number) => (
    <div key={it.src} className="relative overflow-hidden rounded-md bg-surface-2" style={{ aspectRatio: it.ratio }}>
      {it.kind === 'video'
        ? <SampleVideo src={it.src} poster={it.poster} sizes={sizes} priority={i === 0} />
        : <SampleImage src={it.src} sizes={sizes} />}
    </div>
  );
  return (
    <div className="relative h-full overflow-hidden rounded-lg border border-line bg-surface-1">
      <div className={cn('absolute inset-0 grid grid-cols-2 gap-3 p-3', drift && 'auth-drift')}>
        <div className="flex flex-col gap-3">{COL_A.map(tile)}</div>
        <div className="flex flex-col gap-3 pt-16">{COL_B.map((it) => tile(it, 1))}</div>
      </div>
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_top,var(--ink)_8%,color-mix(in_oklab,var(--ink)_55%,transparent)_45%,transparent_75%)]" aria-hidden />
      <div className="absolute inset-x-0 bottom-0 flex flex-col gap-3 p-8">
        <p className="t-display-l text-bone">{t('artTitle')}</p>
        <p className="max-w-sm t-body-l text-bone/80">{t('artBody')}</p>
        <p className="mt-2 inline-flex items-center gap-2 t-caption text-bone/70"><Spark className="text-ember" />{t('artCaption')}</p>
      </div>
      <style>{`@keyframes auth-drift{from{transform:translateY(0)}to{transform:translateY(-12%)}}.auth-drift{animation:auth-drift 28s cubic-bezier(.2,.8,.2,1) infinite alternate}`}</style>
    </div>
  );
}

/** Full-bleed backdrop behind the form: one real still, heavily blurred, so the glass card has something to frost. */
export function AuthBackdrop() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div className="absolute inset-[-8%] scale-110 opacity-45 blur-[48px] saturate-[1.3]">
        <SampleImage src="/samples/images/img-10.jpg" sizes="480px" />
      </div>
      <div className="absolute inset-0 bg-[radial-gradient(120%_80%_at_50%_0%,transparent,var(--ink)_78%)]" />
    </div>
  );
}
