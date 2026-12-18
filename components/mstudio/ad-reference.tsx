'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { motion } from 'motion/react';
import { ArrowRight, FileVideo, Gauge, Loader2, RotateCcw, Sparkles, Timer, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { useRouter } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { DemoTag } from '@/components/ui/badge';
import { Progress } from '@/components/ui/controls';
import { MediaTile } from '@/components/media/media-tile';
import { MediaPickerPopover, type RefItem } from '@/components/studio/reference-uploader';
import { sampleVideos } from '@/lib/samples';
import { cn } from '@/lib/utils';
import { useAnalyze } from './api';
import type { AdAnalysis } from './types';

const beatTone = ['bg-text text-ink', 'bg-surface-3 text-text', 'bg-text-muted text-ink', 'bg-surface-2 text-text'];

export function AdReference() {
  const t = useTranslations('mstudio');
  const router = useRouter();
  const analyze = useAnalyze();
  const [ref, setRef] = React.useState<RefItem | null>(null);
  const [result, setResult] = React.useState<AdAnalysis | null>(null);

  const start = async (r: RefItem) => {
    setRef(r); setResult(null);
    try { setResult(await analyze.mutateAsync(r.url)); } catch { toast.error(t('errors.generic')); }
  };
  const sample = () => {
    const v = sampleVideos[Math.floor(Math.random() * sampleVideos.length)];
    start({ id: v.file, url: v.file, kind: 'video', thumbUrl: v.poster, width: v.width, height: v.height, durationSec: v.duration, name: 'sample' });
  };
  const aspect = ref?.width && ref?.height ? (ref.width > ref.height ? '16:9' : ref.width === ref.height ? '1:1' : '9:16') : '9:16';
  const makeMine = () => {
    if (!result) return;
    const sp = new URLSearchParams({ adType: result.adType, duration: String(result.durationSec), hook: result.hook, aspect });
    router.push(`/app/marketing?${sp.toString()}`);
  };

  return (
    <div className="mx-auto w-full max-w-[1100px] space-y-6 px-3 py-6 sm:px-6 lg:py-8">
      <header>
        <h1 className="t-display-l">{t('nav.adReference')}</h1>
        <p className="mt-2 max-w-2xl t-body-l text-text-muted">{t('ref.body')}</p>
      </header>

      {!ref ? (
        <div className="flex flex-col items-center gap-4 rounded-lg border border-dashed border-line bg-surface-1 px-4 py-12 text-center" data-testid="ref-drop">
          <FileVideo className="size-10 text-text-muted" />
          <div>
            <p className="text-[16px] font-semibold">{t('ref.uploadTitle')}</p>
            <p className="mt-1 t-body text-text-muted">{t('ref.uploadBody')}</p>
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            <MediaPickerPopover kind="video" onPick={start} align="center">
              <Button variant="secondary" data-testid="ref-upload"><Upload />{t('ref.upload')}</Button>
            </MediaPickerPopover>
            <Button variant="ghost" onClick={sample} data-testid="ref-sample"><Sparkles />{t('ref.trySample')}</Button>
          </div>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
          <div className="space-y-2">
            <MediaTile kind="video" src={ref.url} poster={ref.thumbUrl} width={ref.width} height={ref.height} controls fit="contain" className="max-h-[520px] bg-surface-2" />
            <Button variant="ghost" size="sm" onClick={() => { setRef(null); setResult(null); }}><RotateCcw />{t('ref.another')}</Button>
          </div>
          <div className="rounded-lg border border-line bg-surface-1 p-4" aria-live="polite" data-testid="ref-analysis">
            {analyze.isPending || !result ? (
              <div className="flex flex-col gap-3 py-8">
                <span className="inline-flex items-center gap-2 t-label"><Loader2 className="size-4 animate-spin" />{t('ref.analyzing')}</span>
                <Progress value={60} className="animate-pulse" />
                <p className="t-caption text-text-muted">{t('ref.analyzingBody')}</p>
              </div>
            ) : (
              <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-[18px] font-semibold">{t('ref.result')}</h2>
                  <DemoTag label={t('demo')} />
                </div>
                <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <Stat icon={<Timer />} label={t('ref.length')} value={<span dir="ltr">{result.durationSec}s</span>} />
                  <Stat icon={<Sparkles />} label={t('ref.hook')} value={t(`hooks.${result.hook}`)} />
                  <Stat icon={<Gauge />} label={t('ref.pacing')} value={<>{t(`ref.pace.${result.pacing.label}`)} <span className="font-mono text-text-muted" dir="ltr">{result.pacing.cutsPerSec}/s</span></>} />
                  <Stat icon={<FileVideo />} label={t('ref.format')} value={t(`adTypes.${result.adType}`)} />
                </dl>
                <div>
                  <div className="mb-2 t-label text-text-muted">{t('ref.structure')}</div>
                  <div className="flex h-9 w-full overflow-hidden rounded-sm" role="list">
                    {result.beats.map((b, i) => (
                      <div key={i} role="listitem" className={cn('flex min-w-0 items-center justify-center border-e border-ink px-1 text-[11px] font-semibold last:border-e-0', beatTone[i % beatTone.length])} style={{ width: `${((b.end - b.start) / result.durationSec) * 100}%` }}>
                        <span className="truncate">{t(`beats.${b.beat}`)}</span>
                      </div>
                    ))}
                  </div>
                  <ol className="mt-3 space-y-1.5">
                    {result.beats.map((b, i) => (
                      <li key={i} className="flex items-center justify-between gap-3 t-body">
                        <span>{i + 1}. {t(`beats.${b.beat}`)}</span>
                        <span className="font-mono t-caption text-text-muted" dir="ltr">{b.start}s – {b.end}s</span>
                      </li>
                    ))}
                  </ol>
                </div>
                <div className="flex items-center gap-3 rounded-md bg-surface-2 p-3">
                  <span className="font-mono text-[22px] font-semibold" dir="ltr">{result.score}</span>
                  <p className="t-caption text-text-muted">{t('ref.scoreBody')}</p>
                </div>
                <Button variant="secondary" size="lg" className="w-full" onClick={makeMine} data-testid="make-mine">{t('ref.makeMine')}<ArrowRight className="rtl:-scale-x-100" /></Button>
              </motion.div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-md bg-surface-2 p-3 [&_svg]:size-4">
      <dt className="flex items-center gap-1.5 t-caption text-text-muted">{icon}{label}</dt>
      <dd className="mt-1 t-label text-text">{value}</dd>
    </div>
  );
}
