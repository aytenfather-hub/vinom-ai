'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Clapperboard, Film, Loader2, MoreHorizontal, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Link, useRouter } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/controls';
import { Skeleton } from '@/components/ui/card';
import { DemoTag } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { ConfirmDialog, Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@/components/ui/menu';
import { HowItWorks } from '@/components/studio/results-panel';
import { fmtRelative } from '@/lib/utils';
import { useCreateFilm, useDeleteFilm, useFilms } from './api';
import { allShots, filmDuration } from './types';

export function FilmList() {
  const t = useTranslations('film');
  const locale = useLocale();
  const router = useRouter();
  const films = useFilms();
  const create = useCreateFilm();
  const del = useDeleteFilm();
  const [open, setOpen] = React.useState(false);
  const [name, setName] = React.useState('');
  const [starter, setStarter] = React.useState(true);
  const [toDelete, setToDelete] = React.useState<string | null>(null);

  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    try {
      const p = await create.mutateAsync({ name: name.trim() || undefined, starter });
      setOpen(false); setName('');
      router.push(`/app/film/${p.id}`);
    } catch { toast.error(t('errors.generic')); }
  };

  return (
    <div className="mx-auto w-full max-w-[1280px] space-y-8 px-3 py-6 sm:px-6 lg:py-10">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-2xl">
          <p className="t-caption font-semibold uppercase tracking-wide text-text-muted">{t('list.kicker')}</p>
          <h1 className="mt-2 t-display-l">{t('list.title')}</h1>
          <p className="mt-3 t-body-l text-text-muted">{t('list.body')}</p>
        </div>
        <Button variant="secondary" size="lg" onClick={() => setOpen(true)} data-testid="new-film"><Plus />{t('list.new')}</Button>
      </header>

      {films.isLoading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="aspect-[16/10] rounded-lg" />)}</div>
      ) : !films.data?.length ? (
        <EmptyState title={t('list.empty')} description={t('list.emptyBody')} action={<Button variant="secondary" onClick={() => setOpen(true)}><Plus />{t('list.new')}</Button>} />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" data-testid="film-list">
          {films.data.map((f) => {
            const shots = allShots(f.data).length;
            return (
              <li key={f.id} className="group relative overflow-hidden rounded-lg border border-line bg-surface-1">
                <Link href={`/app/film/${f.id}`} className="block" data-testid="film-card">
                  <div className="relative aspect-[21/9] bg-surface-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {f.coverUrl ? <img src={f.coverUrl} alt="" className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" /> : <Film className="m-auto mt-10 size-8 text-text-muted" />}
                    {f.demo && <DemoTag className="absolute start-2 top-2" label={t('demo')} />}
                  </div>
                  <div className="p-3 pe-12">
                    <h2 className="truncate t-label text-text">{f.name}</h2>
                    <p className="mt-0.5 t-caption text-text-muted">{t('list.meta', { scenes: f.data.scenes.length, shots, s: filmDuration(f.data) })} · {fmtRelative(f.updatedAt, locale)}</p>
                  </div>
                </Link>
                <Menu>
                  <MenuTrigger className="absolute bottom-3 end-2 grid size-9 place-items-center rounded-md text-text-muted hover:bg-surface-2 hover:text-text" aria-label={t('list.menu')}><MoreHorizontal className="size-4" /></MenuTrigger>
                  <MenuContent>
                    <MenuItem onSelect={() => router.push(`/app/film/${f.id}`)}><Clapperboard />{t('list.open')}</MenuItem>
                    <MenuItem className="text-danger" onSelect={() => setToDelete(f.id)}><Trash2 className="!text-danger" />{t('list.delete')}</MenuItem>
                  </MenuContent>
                </Menu>
              </li>
            );
          })}
        </ul>
      )}

      <section aria-labelledby="film-how">
        <h2 id="film-how" className="mb-3 text-[18px] font-semibold">{t('list.howTitle')}</h2>
        <HowItWorks steps={[{ title: t('list.how1'), body: t('list.how1b') }, { title: t('list.how2'), body: t('list.how2b') }, { title: t('list.how3'), body: t('list.how3b') }]} />
      </section>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent size="sm">
          <form onSubmit={submit}>
            <DialogHeader><DialogTitle>{t('list.newTitle')}</DialogTitle><DialogDescription>{t('list.newBody')}</DialogDescription></DialogHeader>
            <DialogBody className="space-y-4">
              <Input value={name} onChange={(e) => setName(e.target.value.slice(0, 80))} placeholder={t('list.namePh')} aria-label={t('list.name')} autoFocus data-testid="film-name" />
              <label className="flex items-center justify-between gap-3">
                <span><span className="block t-label">{t('list.starter')}</span><span className="block t-caption text-text-muted">{t('list.starterBody')}</span></span>
                <Switch checked={starter} onCheckedChange={setStarter} />
              </label>
            </DialogBody>
            <DialogFooter>
              <Button variant="ghost" onClick={() => setOpen(false)}>{t('editor.cancel')}</Button>
              <Button type="submit" variant="secondary" disabled={create.isPending} data-testid="film-create">{create.isPending ? <Loader2 className="animate-spin" /> : <Plus />}{t('list.create')}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <ConfirmDialog open={!!toDelete} onOpenChange={(v) => !v && setToDelete(null)} title={t('list.deleteTitle')} description={t('list.deleteBody')} confirmLabel={t('list.delete')} cancelLabel={t('editor.cancel')} danger
        pending={del.isPending} onConfirm={async () => { if (toDelete) await del.mutateAsync(toDelete).catch(() => toast.error(t('errors.generic'))); setToDelete(null); toast.success(t('list.deleted')); }} />
    </div>
  );
}
