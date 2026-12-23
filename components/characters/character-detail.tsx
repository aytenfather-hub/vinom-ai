'use client';
import { isRealData } from '@/lib/env';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { ArrowLeft, Clapperboard, Copy, ImageIcon, Pencil, ShieldCheck, Trash2 } from 'lucide-react';
import { Link, useRouter } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/card';
import { DemoTag } from '@/components/ui/badge';
import { Credits } from '@/components/ui/spark';
import { EmptyState } from '@/components/ui/empty-state';
import { ConfirmDialog, Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Field, Input, Textarea } from '@/components/ui/input';
import { ApiClientError } from '@/lib/api/client';
import { useCharacter, useCharacterMutations } from '@/lib/api/characters';
import { fmtDate } from '@/lib/utils';
import { CharacterStatus } from './parts';
import { TrainingProgress } from './character-wizard';

export function CharacterDetail({ id }: { id: string }) {
  const t = useTranslations('characters');
  const tc = useTranslations('common');
  const locale = useLocale();
  const router = useRouter();
  const { data, isLoading, error } = useCharacter(id);
  const { update, remove } = useCharacterMutations();
  const [editOpen, setEditOpen] = React.useState(false);
  const [delOpen, setDelOpen] = React.useState(false);
  const [name, setName] = React.useState('');
  const [desc, setDesc] = React.useState('');
  const [zoom, setZoom] = React.useState<string | null>(null);

  if (isLoading) {
    return (
      <div className="container-page flex flex-col gap-4 py-8">
        <Skeleton className="h-10 w-64" />
        <div className="grid gap-4 md:grid-cols-[320px_1fr]"><Skeleton className="aspect-[4/5]" /><Skeleton className="h-64" /></div>
      </div>
    );
  }
  if (error || !data) {
    return (
      <div className="container-page py-12">
        <EmptyState
          title={t('notFound.title')}
          description={t('notFound.body')}
          action={<Button variant="secondary" asChild><Link href="/app/characters">{t('back')}</Link></Button>}
        />
      </div>
    );
  }

  const { character: c, images, training } = data;
  const mention = `@${c.handle} `;
  const ready = c.status === 'ready';

  const openEdit = () => { setName(c.name); setDesc(c.description); setEditOpen(true); };
  const saveEdit = async () => {
    try {
      await update.mutateAsync({ id: c.id, name: name.trim(), description: desc.trim() });
      toast.success(t('detail.saved'));
      setEditOpen(false);
    } catch (e) {
      toast.error(e instanceof ApiClientError && e.code === 'invalid_body' ? t('errors.name') : t('errors.generic'));
    }
  };
  const doDelete = async () => {
    try {
      await remove.mutateAsync(c.id);
      toast.success(t('detail.deleted'));
      router.push('/app/characters');
    } catch { toast.error(t('errors.generic')); }
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(`@${c.handle}`); toast.success(t('detail.copied')); } catch { toast.error(t('errors.generic')); }
  };

  return (
    <div className="container-page flex flex-col gap-6 py-6 md:py-10">
      <Link href="/app/characters" className="inline-flex w-fit items-center gap-1.5 t-label text-text-muted hover:text-text">
        <ArrowLeft className="size-4 rtl:-scale-x-100" />{t('back')}
      </Link>

      <div className="grid gap-6 md:grid-cols-[300px_1fr] lg:grid-cols-[360px_1fr]">
        <div className="flex flex-col gap-4">
          <div className="relative overflow-hidden rounded-lg border border-line bg-surface-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={c.coverUrl} alt={c.name} className="aspect-[16/10] w-full object-cover md:aspect-[4/5]" />
            {c.demo ? <DemoTag className="absolute end-2 top-2" label={t('demo')} /> : null}
          </div>
          <div className="flex flex-col gap-2">
            <Button variant="secondary" size="lg" asChild={ready} disabled={!ready} data-testid="use-in-image">
              {ready ? <Link href={`/app/image?prompt=${encodeURIComponent(mention)}`}><ImageIcon />{t('useImage')}</Link> : <><ImageIcon />{t('useImage')}</>}
            </Button>
            {/* characters in video are not live on the real site yet: no button there until they are */}
            {!isRealData() ? (
              <Button variant="secondary" size="lg" asChild={ready} disabled={!ready} data-testid="use-in-video">
                {ready ? <Link href={`/app/video?prompt=${encodeURIComponent(mention)}`}><Clapperboard />{t('useVideo')}</Link> : <><Clapperboard />{t('useVideo')}</>}
              </Button>
            ) : null}
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="t-display-m break-words" data-testid="char-name-heading">{c.name}</h1>
                <CharacterStatus c={c} />
              </div>
              <button type="button" onClick={copy} className="inline-flex w-fit items-center gap-1.5 rounded-sm font-mono t-label text-text-muted hover:text-text" aria-label={t('detail.copyHandle')} dir="ltr">
                @{c.handle}<Copy className="size-3.5" />
              </button>
              {c.description ? <p className="max-w-2xl t-body text-text-muted">{c.description}</p> : null}
            </div>
            <div className="flex gap-2">
              <Button variant="outline" onClick={openEdit} data-testid="char-rename"><Pencil />{t('detail.rename')}</Button>
              <Button variant="danger" onClick={() => setDelOpen(true)} data-testid="char-delete"><Trash2 />{tc('delete')}</Button>
            </div>
          </div>

          {c.status === 'training' || c.status === 'failed' ? <TrainingProgress id={c.id} compact /> : null}

          <section aria-labelledby="train-info" className="rounded-lg border border-line bg-surface-1 p-4">
            <h2 id="train-info" className="mb-3 t-label text-text">{t('detail.training')}</h2>
            <dl className="grid grid-cols-2 gap-3 t-caption sm:grid-cols-4">
              <Info label={t('detail.images')} value={<span className="font-mono">{c.imageCount}</span>} />
              <Info label={t('detail.created')} value={fmtDate(c.createdAt, locale)} />
              <Info label={t('detail.consent')} value={c.consentAt ? <span className="inline-flex items-center gap-1"><ShieldCheck className="size-3.5 text-success" />{fmtDate(c.consentAt, locale)}</span> : '—'} />
              <Info label={t('detail.cost')} value={training ? (training.refunded ? <span className="text-text-muted">{t('detail.refunded')}</span> : <Credits value={training.cost} className="text-ember-ink" />) : <span className="text-text-muted">{t('detail.included')}</span>} />
            </dl>
            <p className="mt-3 t-caption text-text-muted">{t('detail.howToUse', { handle: c.handle })}</p>
          </section>

          <section aria-labelledby="gallery" className="flex flex-col gap-3">
            <h2 id="gallery" className="t-label text-text">{t('detail.gallery')} <span className="font-mono text-text-muted">{images.length}</span></h2>
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
              {images.map((im) => (
                <li key={im.id}>
                  <button type="button" onClick={() => setZoom(im.url)} className="block aspect-square w-full overflow-hidden rounded-md bg-surface-2 focus-visible:outline-2 focus-visible:outline-ultra" aria-label={t('detail.zoom')}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={im.url} alt="" loading="lazy" className="size-full object-cover transition-transform hover:scale-105" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent size="sm">
          <DialogHeader><DialogTitle>{t('detail.renameTitle')}</DialogTitle></DialogHeader>
          <DialogBody className="flex flex-col gap-4">
            <Field label={t('details.name')} htmlFor="edit-name"><Input id="edit-name" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} data-testid="edit-name" /></Field>
            <Field label={t('details.description')} htmlFor="edit-desc"><Textarea id="edit-desc" rows={3} value={desc} maxLength={400} onChange={(e) => setDesc(e.target.value)} /></Field>
          </DialogBody>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setEditOpen(false)}>{tc('cancel')}</Button>
            <Button variant="secondary" onClick={saveEdit} disabled={name.trim().length < 2 || update.isPending} data-testid="edit-save">{tc('save')}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={delOpen}
        onOpenChange={setDelOpen}
        title={t('detail.deleteTitle', { name: c.name })}
        description={c.status === 'training' ? t('detail.deleteTraining') : t('detail.deleteBody')}
        confirmLabel={tc('delete')}
        cancelLabel={tc('cancel')}
        onConfirm={doDelete}
        danger
        pending={remove.isPending}
      />

      <Dialog open={!!zoom} onOpenChange={(v) => !v && setZoom(null)}>
        <DialogContent size="lg">
          <DialogHeader><DialogTitle>{c.name}</DialogTitle></DialogHeader>
          <DialogBody>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {zoom ? <img src={zoom} alt={c.name} className="mx-auto max-h-[70dvh] rounded-md object-contain" /> : null}
          </DialogBody>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Info({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-md bg-surface-2 p-3">
      <dt className="text-text-muted">{label}</dt>
      <dd className="mt-1 text-[14px] text-text">{value}</dd>
    </div>
  );
}
