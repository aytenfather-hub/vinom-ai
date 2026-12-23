'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { AnimatePresence, motion, useAnimationControls, useReducedMotion } from 'motion/react';
import { ArrowLeft, ArrowRight, RotateCcw } from 'lucide-react';
import { LogoIntro } from '@/components/brand/logo-intro';
import { GenerateButton } from '@/components/studio/generate-button';
import { MediaTile } from '@/components/media/media-tile';
import { Button } from '@/components/ui/button';
import { Spark } from '@/components/ui/spark';
import { NumberRoll } from '@/components/ui/number-roll';
import { ToolCard } from '@/components/marketing/tool-card';
import { communityItems } from '@/components/marketing/community-masonry';
import { getTool } from '@/lib/catalog/tools';
import { sampleImages } from '@/lib/samples';
import { quote } from '@/config/pricing';
import { DISPLAY_CTX } from '@/lib/catalog/tool-prices';
import { duration, ease } from '@/lib/motion';
import { cn } from '@/lib/utils';
import { CursorGlow } from './cursor-glow';
import { EmberField, canRunEmbers } from './ember-field';
import { SplitReveal } from './reveal';

/** the button's price is a real quote() (Seedance 1 Lite, 5 s at 720p), not a typed number */
const DEMO_QUOTE = quote('video.create', { model: 'seedance-1-lite', duration: 5, resolution: '720p' }, DISPLAY_CTX);

function Demo({ id, children, onReplay, className }: { id: string; children: React.ReactNode; onReplay?: () => void; className?: string }) {
  const t = useTranslations('dev.motion');
  return (
    <section aria-labelledby={`m-${id}`} className={cn('flex flex-col gap-4 rounded-lg border border-line bg-surface-1 p-5', className)} data-testid={`motion-${id}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 id={`m-${id}`} className="text-[16px] font-semibold">{t(`items.${id}.title`)}</h2>
          <p className="t-caption text-text-muted">{t(`items.${id}.body`)}</p>
        </div>
        {onReplay ? (
          <Button variant="secondary" size="sm" onClick={onReplay} data-testid={`replay-${id}`} className="shrink-0">
            <RotateCcw className="size-3.5" />{t('replay')}
          </Button>
        ) : null}
      </div>
      <div className="relative flex min-h-48 flex-1 items-center justify-center overflow-hidden rounded-md bg-ink">{children}</div>
    </section>
  );
}

function useKey() {
  const [k, setK] = React.useState(0);
  return [k, () => setK((x) => x + 1)] as const;
}

function useGenerateDemo() {
  const [progress, setProgress] = React.useState<number | null>(null);
  const timer = React.useRef<number | null>(null);
  const stop = () => { if (timer.current) window.clearInterval(timer.current); timer.current = null; };
  const start = React.useCallback(() => {
    stop();
    setProgress(0);
    timer.current = window.setInterval(() => {
      setProgress((p) => {
        const n = (p ?? 0) + 3 + Math.random() * 4;
        if (n >= 100) { stop(); window.setTimeout(() => setProgress(null), 500); return 100; }
        return n;
      });
    }, 180);
  }, []);
  React.useEffect(() => stop, []);
  const running = typeof progress === 'number' && progress < 100;
  return { start, node: (
    <div className="w-full max-w-sm px-4">
      <GenerateButton
        quote={DEMO_QUOTE}
        state={running ? 'submitting' : 'ready'}
        onGenerate={start}
        onGetCredits={() => {}}
        progress={progress}
        etaSec={running ? Math.max(1, Math.round(((100 - (progress ?? 0)) / 5) * 0.18)) : null}
        testId="motion-generate-btn"
      />
    </div>
  ) };
}

function CreditsDemo() {
  const t = useTranslations('dev.motion');
  const [balance, setBalance] = React.useState(229);
  const controls = useAnimationControls();
  const change = (d: number) => {
    setBalance((b) => Math.max(0, b + d));
    controls.start({ scale: [1, 1.6, 1], rotate: [0, 90, 90], opacity: [1, 0.6, 1], transition: { duration: 0.6, ease: [0.2, 0.8, 0.2, 1] } });
  };
  return (
    <div className="flex flex-col items-center gap-5">
      <span className="inline-flex items-center gap-2 rounded-md bg-surface-2 px-4 py-3 text-text">
        <motion.span animate={controls} className="inline-grid text-ember-ink"><Spark className="size-6" /></motion.span>
        <NumberRoll value={balance} className="t-credits text-[34px]" />
      </span>
      <div className="flex flex-wrap justify-center gap-2">
        <Button variant="secondary" size="sm" onClick={() => change(-30)} data-testid="motion-spend">{t('spend')}</Button>
        <Button variant="secondary" size="sm" onClick={() => change(500)} data-testid="motion-topup">{t('topup')}</Button>
      </div>
    </div>
  );
}

function TransitionDemo({ replayKey }: { replayKey: number }) {
  const t = useTranslations('dev.motion');
  const rtl = useLocale() === 'ar';
  const [[page, step], setPage] = React.useState<[number, 1 | -1]>([0, 1]);
  const go = React.useCallback((s: 1 | -1) => setPage(([p]) => [(p + (s === 1 ? 1 : 2)) % 3, s]), []);
  React.useEffect(() => { if (replayKey) go(1); }, [replayKey, go]);
  const dir = (rtl ? -1 : 1) * step;
  const variants = {
    hidden: (d: number) => ({ opacity: 0, x: 40 * d, filter: 'blur(4px)' }),
    show: { opacity: 1, x: 0, filter: 'blur(0px)', transition: { duration: duration.base, ease: ease.brand } },
    exit: (d: number) => ({ opacity: 0, x: -40 * d, transition: { duration: duration.fast } }),
  };
  return (
    <div className="flex w-full flex-col items-center gap-4 p-4">
      <div className="relative h-28 w-full max-w-sm overflow-hidden rounded-md border border-line bg-surface-1">
        <AnimatePresence mode="wait" initial={false} custom={dir}>
          <motion.div key={page} custom={dir} variants={variants} initial="hidden" animate="show" exit="exit" className="absolute inset-0 flex flex-col justify-center gap-2 p-4">
            <span className="t-label text-text">{page === 1 ? t('pageB') : t('pageA')}</span>
            <span className="t-caption text-text-muted">{t('pageBody', { n: page + 1 })}</span>
            <span className="flex gap-1.5">{[0, 1, 2].map((i) => <span key={i} className={cn('h-2 rounded-full', i === page ? 'w-10 bg-text-muted' : 'w-6 bg-surface-3')} />)}</span>
          </motion.div>
        </AnimatePresence>
      </div>
      <div className="flex gap-2">
        <Button variant="secondary" size="icon" onClick={() => go(-1)} aria-label={t('prev')}><ArrowLeft className="rtl:-scale-x-100" /></Button>
        <Button variant="secondary" size="icon" onClick={() => go(1)} aria-label={t('next')}><ArrowRight className="rtl:-scale-x-100" /></Button>
      </div>
    </div>
  );
}

export function MotionShowcase() {
  const t = useTranslations('dev.motion');
  const reduceMq = useReducedMotion();
  const [reduce, setReduce] = React.useState(false);
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => { setReduce(!!reduceMq); setMounted(true); }, [reduceMq]);
  const [logoK, replayLogo] = useKey();
  const [revealK, replayReveal] = useKey();
  const [transK, replayTrans] = useKey();
  const [splitK, replaySplit] = useKey();
  const [embersOk, setEmbersOk] = React.useState(true);
  React.useEffect(() => setEmbersOk(canRunEmbers()), []);
  const gen = useGenerateDemo();
  const tool = getTool('create-video')!;
  const img = sampleImages[3];
  return (
    <div className="flex flex-col gap-6">
      {reduce ? <p className="rounded-md bg-surface-2 px-4 py-3 t-body text-text-muted" role="status">{t('reducedOn')}</p> : null}
      <div className="grid gap-4 md:grid-cols-2">
        <Demo id="logo" onReplay={replayLogo}><LogoIntro key={logoK} size={72} /></Demo>
        <Demo id="generate" onReplay={gen.start}>{mounted ? gen.node : <div className="h-14 w-full max-w-sm" />}</Demo>
        <Demo id="credits"><CreditsDemo /></Demo>
        <Demo id="reveal" onReplay={replayReveal}>
          {mounted ? <MediaTile key={revealK} reveal kind="image" src={img.file} width={img.width} height={img.height} className="m-4 w-full max-w-[220px]" alt="" /> : <div className="m-4 aspect-square w-full max-w-[220px]" />}
        </Demo>
        <Demo id="masonry" className="md:col-span-2">
          <div className="w-full columns-3 gap-2 p-3 md:columns-6 [&>*]:mb-2">
            {communityItems(6).map((it) => (
              <MediaTile key={it.id} kind={it.kind} src={it.src} poster={it.poster} width={it.width} height={it.height} className="break-inside-avoid" />
            ))}
          </div>
        </Demo>
        <Demo id="cursor">
          <CursorGlow size={320} />
          <span className="relative t-label text-text-muted">{t('moveHere')}</span>
        </Demo>
        <Demo id="tilt">
          <div className="w-full max-w-[260px] p-4"><ToolCard tool={tool} compact /></div>
        </Demo>
        <Demo id="transition" onReplay={replayTrans}><TransitionDemo replayKey={transK} /></Demo>
        <Demo id="split" onReplay={replaySplit}>
          <SplitReveal key={splitK} as="p" trigger="load" className="t-display-l px-4 text-center">{t('splitSample')}</SplitReveal>
        </Demo>
        <Demo id="embers" className="md:col-span-2">
          <div className="relative h-64 w-full">
            <EmberField />
            {!embersOk ? <p className="absolute inset-x-4 bottom-4 text-center t-caption text-text-muted">{t('embersOff')}</p> : null}
          </div>
        </Demo>
      </div>
    </div>
  );
}
