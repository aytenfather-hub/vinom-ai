'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Copy, Download, ExternalLink, Heart, RotateCcw, Trash2, Wand2, X } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { SideSheet } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/card';
import { DemoTag } from '@/components/ui/badge';
import { Credits } from '@/components/ui/spark';
import { ConfirmDialog } from '@/components/ui/dialog';
import { MediaTile } from '@/components/media/media-tile';
import { useAssetBulk, useAssetDetail, useAssetPatch } from '@/lib/api/library';
import { getModel } from '@/lib/catalog/models';
import { useFlags } from '@/lib/api/catalog';
import { notReady } from '@/config/availability';
import { cn, fmtBytes, fmtDate, fmtDuration } from '@/lib/utils';
import { downloadSequential } from './download';
import { trashDaysLeft } from './asset-card';
import { UseIn } from './use-in';

/** Right-side (end) drawer with preview, rename, metadata, prompt and the generation link. */
export function AssetDrawer({ id, onOpenChange }: { id: string | null; onOpenChange: (open: boolean) => void }) {
  const t = useTranslations('assets');
  return (
    <SideSheet open={!!id} onOpenChange={onOpenChange} title={t('detail.title')} side="end" className="w-[min(94vw,440px)]">
      {id ? <DrawerBody id={id} onClose={() => onOpenChange(false)} /> : null}
    </SideSheet>
  );
}

function DrawerBody({ id, onClose }: { id: string; onClose: () => void }) {
  const t = useTranslations('assets');
  const tc = useTranslations('common');
  const locale = useLocale();
  const q = useAssetDetail(id);
  const flags = useFlags();
  const patch = useAssetPatch();
  const bulk = useAssetBulk();
  const [name, setName] = React.useState('');
  const [confirm, setConfirm] = React.useState(false);
  const a = q.data?.asset;
  React.useEffect(() => { if (a) setName(a.name); }, [a?.id, a?.name]); // eslint-disable-line react-hooks/exhaustive-deps

  if (q.isError) return <p className="p-5 t-body text-text-muted">{tc('errorGeneric')}</p>;
  if (!a) return <div className="space-y-3 p-5"><Skeleton className="aspect-square w-full" /><Skeleton className="h-10 w-full" /><Skeleton className="h-24 w-full" /></div>;

  const g = q.data!.generation;
  const days = trashDaysLeft(a);
  const saveName = (e: React.FormEvent) => {
    e.preventDefault();
    const v = name.trim();
    if (!v || v === a.name) return;
    patch.mutate({ id: a.id, name: v }, { onSuccess: () => toast.success(t('toast.renamed')), onError: () => toast.error(t('toast.error')) });
  };
  const remoteUrl = a.url.startsWith('data:') ? '' : a.url;
  // a video goes to Edit Video only once it runs for real (`ready.video_edit`); until then to the video studio
  const editReady = !notReady('edit-video', flags);
  const studioHref = g
    ? `${g.tool.startsWith('video') ? '/app/video' : g.tool.startsWith('audio') ? '/app/audio' : '/app/image'}?prompt=${encodeURIComponent(g.prompt)}`
    : a.kind === 'image' ? (remoteUrl ? `/app/image?ref=${encodeURIComponent(remoteUrl)}` : '/app/image')
    : a.kind === 'video' ? (editReady && remoteUrl ? `/app/video?tab=edit&src=${encodeURIComponent(remoteUrl)}` : '/app/video') : '/app/audio';
  const rows: [string, React.ReactNode][] = [
    [t('detail.kind'), t(`kind.${a.kind}`)],
    [t('detail.source'), a.source === 'upload' ? t('card.uploaded') : t('card.generated')],
    [t('detail.size'), <span key="s" dir="ltr">{fmtBytes(a.sizeBytes)}</span>],
    ...(a.width && a.height ? [[t('detail.dimensions'), <span key="d" dir="ltr" className="font-mono">{a.width}×{a.height}</span>] as [string, React.ReactNode]] : []),
    ...(a.durationSec ? [[t('detail.duration'), <span key="u" dir="ltr" className="font-mono">{fmtDuration(a.durationSec)}</span>] as [string, React.ReactNode]] : []),
    [t('detail.created'), fmtDate(a.createdAt, locale, { dateStyle: 'medium', timeStyle: 'short' })],
    ...(a.trashedAt ? [[t('detail.trashed'), `${fmtDate(a.trashedAt, locale)} · ${t('trash.daysLeft', { n: days ?? 0 })}`] as [string, React.ReactNode]] : []),
    [t('detail.folder'), q.data!.folder?.name ?? t('detail.noFolder')],
  ];

  return (
    <div className="flex min-h-full flex-col" data-testid="asset-drawer">
      <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
        <h2 className="t-label text-text">{t('detail.title')}</h2>
        <button type="button" onClick={onClose} className="grid size-10 place-items-center rounded-md text-text-muted hover:bg-surface-2 hover:text-text" aria-label={t('detail.close')}><X className="size-5" /></button>
      </div>
      <div className="flex-1 space-y-5 p-4">
        <div className="relative overflow-hidden rounded-md bg-surface-2">
          <MediaTile kind={a.kind} src={a.url} poster={a.thumbUrl} width={a.width} height={a.height} controls fit="contain" className="max-h-[46dvh] w-full" alt={a.name} />
          {a.demo ? <DemoTag className="absolute end-2 top-2" label={tc('demo')} /> : null}
        </div>

        <form onSubmit={saveName} className="space-y-1.5">
          <label htmlFor="asset-name" className="t-label text-text-muted">{t('detail.name')}</label>
          <div className="flex gap-2">
            <Input id="asset-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={160} className="h-10" data-testid="asset-rename" />
            <Button type="submit" variant="secondary" disabled={!name.trim() || name.trim() === a.name || patch.isPending} data-testid="asset-rename-save">{tc('save')}</Button>
          </div>
        </form>

        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 t-caption">
          {rows.map(([k, v]) => (<React.Fragment key={k}><dt className="text-text-muted">{k}</dt><dd className="min-w-0 text-text">{v}</dd></React.Fragment>))}
        </dl>

        {g ? (
          <section className="space-y-2 rounded-md border border-line bg-surface-1 p-3" aria-label={t('detail.usedIn')}>
            <div className="flex items-center justify-between gap-2">
              <h3 className="t-label text-text">{t('detail.usedIn')}</h3>
              <Credits value={g.cost} className="text-ember-ink" />
            </div>
            <p className="t-caption text-text-muted">{getModel(g.model)?.name ?? g.model} · {fmtDate(g.createdAt, locale)}</p>
            <p className="[unicode-bidi:plaintext] rtl:text-right t-body text-text">{g.prompt || '—'}</p>
            <div className="flex flex-wrap gap-2 pt-1">
              <Button variant="ghost" size="sm" onClick={async () => { await navigator.clipboard?.writeText(g.prompt).catch(() => {}); toast.success(tc('copied')); }}><Copy />{t('detail.copyPrompt')}</Button>
              <Button asChild variant="ghost" size="sm"><Link href={`/app/history?open=${g.id}`} data-testid="asset-open-generation"><ExternalLink />{t('detail.openGeneration')}</Link></Button>
            </div>
          </section>
        ) : null}

        {!a.trashedAt ? <UseIn asset={a} /> : null}
      </div>

      <div className="sticky bottom-0 flex flex-wrap gap-2 border-t border-line bg-surface-1 p-4">
        {a.trashedAt ? (
          <>
            <Button variant="secondary" onClick={() => bulk.mutate({ ids: [a.id], action: 'restore' }, { onSuccess: () => { toast.success(t('toast.restored', { n: 1 })); onClose(); } })}><RotateCcw />{t('detail.restore')}</Button>
            <Button variant="danger" onClick={() => setConfirm(true)}><Trash2 />{t('detail.deleteForever')}</Button>
          </>
        ) : (
          <>
            <Button variant="secondary" onClick={() => downloadSequential([{ url: a.url, name: a.name }])}><Download />{t('detail.download')}</Button>
            <Button variant="secondary" aria-pressed={a.favorite} onClick={() => patch.mutate({ id: a.id, favorite: !a.favorite })}>
              <Heart className={cn(a.favorite && 'fill-current text-ember-ink')} />{a.favorite ? t('detail.unfavorite') : t('detail.favorite')}
            </Button>
            <Button asChild variant="ghost"><Link href={studioHref}><Wand2 />{t('detail.recreate')}</Link></Button>
            <Button variant="danger" className="ms-auto" onClick={() => bulk.mutate({ ids: [a.id], action: 'trash' }, { onSuccess: () => { toast.success(t('toast.trashed', { n: 1 })); onClose(); } })} data-testid="asset-drawer-delete"><Trash2 />{t('detail.delete')}</Button>
          </>
        )}
      </div>
      <ConfirmDialog open={confirm} onOpenChange={setConfirm} title={t('trash.confirmTitle', { n: 1 })} description={t('trash.confirmBody')} confirmLabel={t('detail.deleteForever')} cancelLabel={tc('cancel')} danger
        onConfirm={() => bulk.mutate({ ids: [a.id], action: 'delete' }, { onSuccess: () => { setConfirm(false); toast.success(t('toast.deleted', { n: 1 })); onClose(); } })} />
    </div>
  );
}
