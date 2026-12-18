'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { Clapperboard, Download, Loader2, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/controls';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ApiClientError } from '@/lib/api/client';
import { useFilmExport } from './api';
import { SequencePlayer } from './sequence-player';
import type { FilmProject } from './types';

export function FilmExportDialog({ open, onOpenChange, project, readyShots, totalShots }: {
  open: boolean; onOpenChange: (v: boolean) => void; project: FilmProject; readyShots: number; totalShots: number;
}) {
  const t = useTranslations('film');
  const ex = useFilmExport(project.id);
  const e = project.data.export;
  const [time, setTime] = React.useState(0);
  const [playing, setPlaying] = React.useState(false);
  React.useEffect(() => { if (!open) { setPlaying(false); setTime(0); } }, [open]);

  const start = async () => {
    try { await ex.start.mutateAsync(); } catch (err) {
      toast.error(err instanceof ApiClientError && err.code === 'no_shots' ? t('export.needShots') : t('errors.generic'));
    }
  };
  const clips = (e?.clips ?? []).map((c, i) => ({ id: `${e?.id}_${i}`, duration: c.duration, video: c.url, poster: c.poster, seed: `${i}` }));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg" data-testid="film-export-dialog">
        <DialogHeader>
          <DialogTitle>{t('export.title')}</DialogTitle>
          <DialogDescription>{t('export.body')}</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          {!e ? (
            <div className="space-y-3 rounded-md bg-surface-2 p-4">
              <div className="flex items-center gap-2 t-label"><Clapperboard className="size-4" />{t('export.ready', { n: readyShots, total: totalShots })}</div>
              {readyShots < totalShots && <p className="t-caption text-text-muted">{readyShots === 0 ? t('export.needShots') : t('export.skipped', { n: totalShots - readyShots })}</p>}
              <p className="t-caption text-text-muted">{t('export.free')}</p>
            </div>
          ) : e.status === 'rendering' ? (
            <div className="space-y-3 rounded-md bg-surface-2 p-4" aria-live="polite" data-testid="film-export-progress">
              <div className="flex items-center justify-between t-label"><span className="inline-flex items-center gap-2"><Loader2 className="size-4 animate-spin" />{t('export.rendering')}</span><span className="font-mono" dir="ltr">{e.progress}%</span></div>
              <Progress value={e.progress} />
              <p className="t-caption text-text-muted">{t('export.combining', { n: e.clips.length })}</p>
            </div>
          ) : (
            <div className="space-y-3" data-testid="film-final">
              <SequencePlayer clips={clips} time={time} onTime={setTime} playing={playing} onPlayingChange={setPlaying} aspect={project.data.settings.aspectRatio} />
              <p className="t-caption text-text-muted">{t('export.done', { n: e.clips.length, s: e.totalSec })}</p>
            </div>
          )}
        </DialogBody>
        <DialogFooter>
          {e?.status === 'done' && (
            <>
              <Button variant="ghost" onClick={() => ex.clear.mutate()}><RotateCcw />{t('export.again')}</Button>
              <Button asChild variant="secondary"><a href={e.clips[0]?.url} download={`${project.name}.mp4`}><Download />{t('export.download')}</a></Button>
            </>
          )}
          {!e && (
            <Button variant="secondary" onClick={start} disabled={readyShots === 0 || ex.start.isPending} data-testid="film-export-start">
              {ex.start.isPending ? <Loader2 className="animate-spin" /> : <Clapperboard />}{t('export.start')}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
