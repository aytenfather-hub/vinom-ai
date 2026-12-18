'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Folder, FolderOpen, FolderPlus, Inbox, MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from '@/components/ui/menu';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/card';
import { ApiClientError } from '@/lib/api/client';
import { useFolderMutations, useFolders, type FolderRow } from '@/lib/api/library';
import { cn } from '@/lib/utils';
import { NameDialog } from '@/components/library/name-dialog';

export type FolderSel = 'all' | 'unfiled' | string;

/** Folder navigation: vertical list on desktop, scrollable chip row on mobile. Create / rename / delete (owner-checked server-side). */
export function FolderNav({ value, onChange, allCount }: { value: FolderSel; onChange: (v: FolderSel) => void; allCount?: number }) {
  const t = useTranslations('assets');
  const tc = useTranslations('common');
  const q = useFolders();
  const m = useFolderMutations();
  const [dialog, setDialog] = React.useState<{ mode: 'create' } | { mode: 'rename'; f: FolderRow } | null>(null);
  const [del, setDel] = React.useState<FolderRow | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const folders = q.data?.items ?? [];
  const errMsg = (e: unknown) => (e instanceof ApiClientError && e.code === 'folder_exists' ? t('folders.exists') : t('toast.error'));

  const submit = (name: string) => {
    setError(null);
    if (dialog?.mode === 'create') {
      m.create.mutate(name, { onSuccess: (f) => { setDialog(null); toast.success(t('folders.created', { name: f.name })); onChange(f.id); }, onError: (e) => setError(errMsg(e)) });
    } else if (dialog?.mode === 'rename') {
      m.rename.mutate({ id: dialog.f.id, name }, { onSuccess: () => { setDialog(null); toast.success(t('folders.renamed')); }, onError: (e) => setError(errMsg(e)) });
    }
  };

  const items: { id: FolderSel; name: string; count?: number; icon: React.ReactNode; folder?: FolderRow }[] = [
    { id: 'all', name: t('folders.all'), count: allCount, icon: <FolderOpen /> },
    { id: 'unfiled', name: t('folders.unfiled'), count: q.data?.unfiled, icon: <Inbox /> },
    ...folders.map((f) => ({ id: f.id, name: f.name, count: f.count, icon: <Folder />, folder: f })),
  ];

  const actions = (f: FolderRow, className?: string) => (
    <Menu>
      <MenuTrigger className={cn('grid size-8 shrink-0 place-items-center rounded-sm text-text-muted hover:bg-surface-3 hover:text-text', className)} aria-label={t('folders.actions', { name: f.name })} data-testid="folder-actions">
        <MoreHorizontal className="size-4" />
      </MenuTrigger>
      <MenuContent>
        <MenuItem onSelect={() => { setError(null); setDialog({ mode: 'rename', f }); }} data-testid="folder-rename"><Pencil />{t('folders.rename')}</MenuItem>
        <MenuSeparator />
        <MenuItem onSelect={() => setDel(f)} className="text-danger" data-testid="folder-delete"><Trash2 className="!text-danger" />{t('folders.delete')}</MenuItem>
      </MenuContent>
    </Menu>
  );

  return (
    <>
      {/* desktop */}
      <nav className="hidden lg:block" aria-label={t('folders.title')} data-testid="folder-nav">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="t-caption font-semibold uppercase tracking-wide text-text-muted">{t('folders.title')}</h2>
          <button type="button" onClick={() => { setError(null); setDialog({ mode: 'create' }); }} className="grid size-8 place-items-center rounded-sm text-text-muted hover:bg-surface-2 hover:text-text" aria-label={t('folders.new')} data-testid="folder-new">
            <FolderPlus className="size-4" />
          </button>
        </div>
        {q.isLoading ? <div className="space-y-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-9" />)}</div> : (
          <ul className="space-y-0.5">
            {items.map((it) => {
              const active = value === it.id;
              return (
                <li key={it.id} className={cn('group flex items-center rounded-md', active ? 'bg-surface-2' : 'hover:bg-surface-2/60')}>
                  <button type="button" onClick={() => onChange(it.id)} aria-current={active ? 'true' : undefined} className={cn('flex h-10 min-w-0 flex-1 items-center gap-2.5 px-3 t-label [&_svg]:size-4 [&_svg]:shrink-0', active ? 'text-text' : 'text-text-muted hover:text-text')} data-testid="folder-item" data-folder={it.id}>
                    {it.icon}<span className="truncate">{it.name}</span>
                    {it.count !== undefined ? <span className="ms-auto font-mono text-[11px] text-text-muted">{it.count}</span> : null}
                  </button>
                  {it.folder ? actions(it.folder, 'me-1 md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100 data-[state=open]:opacity-100') : null}
                </li>
              );
            })}
          </ul>
        )}
      </nav>

      {/* mobile */}
      <div className="no-scrollbar -mx-4 flex items-center gap-2 overflow-x-auto px-4 lg:hidden" role="navigation" aria-label={t('folders.title')}>
        {items.map((it) => {
          const active = value === it.id;
          return (
            <span key={it.id} className={cn('flex shrink-0 items-center rounded-md border', active ? 'border-text bg-surface-2' : 'border-line')}>
              <button type="button" onClick={() => onChange(it.id)} aria-current={active ? 'true' : undefined} className={cn('flex h-10 items-center gap-2 px-3 t-label [&_svg]:size-4', active ? 'text-text' : 'text-text-muted')}>
                {it.icon}<span className="max-w-[10rem] truncate">{it.name}</span>
                {it.count !== undefined ? <span className="font-mono text-[11px] text-text-muted">{it.count}</span> : null}
              </button>
              {active && it.folder ? actions(it.folder, 'me-1') : null}
            </span>
          );
        })}
        <button type="button" onClick={() => { setError(null); setDialog({ mode: 'create' }); }} className="flex h-10 shrink-0 items-center gap-2 rounded-md border border-dashed border-line px-3 t-label text-text-muted hover:text-text">
          <FolderPlus className="size-4" />{t('folders.new')}
        </button>
      </div>

      <NameDialog
        open={!!dialog}
        onOpenChange={(v) => !v && setDialog(null)}
        title={dialog?.mode === 'rename' ? t('folders.renameTitle') : t('folders.new')}
        label={t('folders.name')}
        placeholder={t('folders.namePlaceholder')}
        initial={dialog?.mode === 'rename' ? dialog.f.name : ''}
        submitLabel={dialog?.mode === 'rename' ? tc('save') : t('folders.create')}
        onSubmit={submit}
        pending={m.create.isPending || m.rename.isPending}
        error={error}
        testId="folder-dialog"
      />
      <ConfirmDialog
        open={!!del}
        onOpenChange={(v) => !v && setDel(null)}
        title={del ? t('folders.deleteTitle', { name: del.name }) : ''}
        description={del ? t('folders.deleteBody', { n: del.count }) : ''}
        confirmLabel={t('folders.delete')}
        cancelLabel={tc('cancel')}
        danger
        pending={m.remove.isPending}
        onConfirm={() => {
          if (!del) return;
          const f = del;
          m.remove.mutate(f.id, {
            onSuccess: (r) => { setDel(null); toast.success(t('folders.deleted', { n: r.moved })); if (value === f.id) onChange('all'); },
            onError: () => toast.error(t('toast.error')),
          });
        }}
      />
    </>
  );
}
