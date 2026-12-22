'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import { toast } from 'sonner';
import { useIsDemo } from '@/components/providers/demo-only';
import { Download, FolderInput, FolderMinus, Heart, HeartOff, Link2, RotateCcw, Search, SlidersHorizontal, Trash2, Upload, UploadCloud, X } from 'lucide-react';
import { Link, usePathname, useRouter } from '@/i18n/navigation';
import { Tabs } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/controls';
import { Skeleton } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuTrigger } from '@/components/ui/menu';
import { PageHeader } from '@/components/library/page-header';
import { ApiClientError } from '@/lib/api/client';
import { useUploadAsset } from '@/lib/api/hooks';
import { useAssetBulk, useAssetList, useAssetPatch, useFolders, useShareAssets, type AssetListFilters, type BulkAction } from '@/lib/api/library';
import { cn } from '@/lib/utils';
import type { Asset } from '@/lib/types';
import { AssetCard } from './asset-card';
import { AssetDrawer } from './asset-drawer';
import { FolderNav, type FolderSel } from './folder-sidebar';
import { downloadSequential } from './download';
import { useAppealAction } from '@/components/feedback/appeal-action';

const TABS = ['all', 'images', 'videos', 'audio', 'uploads', 'favorites', 'trash'] as const;
type Tab = (typeof TABS)[number];
const countKey = { all: 'all', images: 'image', videos: 'video', audio: 'audio', uploads: 'uploads', favorites: 'favorites', trash: 'trash' } as const;

function useDebounced<T>(v: T, ms = 250) {
  const [d, setD] = React.useState(v);
  React.useEffect(() => { const id = setTimeout(() => setD(v), ms); return () => clearTimeout(id); }, [v, ms]);
  return d;
}

export function AssetsBrowser() {
  const isDemo = useIsDemo();
  const t = useTranslations('assets');
  const tc = useTranslations('common');
  const sp = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const initialTab = (TABS as readonly string[]).includes(sp.get('tab') ?? '') ? (sp.get('tab') as Tab) : 'all';
  const [tab, setTab] = React.useState<Tab>(initialTab);
  const [folder, setFolder] = React.useState<FolderSel>(sp.get('folder') ?? 'all');
  const [query, setQuery] = React.useState('');
  const [source, setSource] = React.useState('any');
  const [since, setSince] = React.useState('any');
  const [sort, setSort] = React.useState('newest');
  const [showFilters, setShowFilters] = React.useState(false);
  const [selected, setSelected] = React.useState<Set<string>>(new Set());
  const anchor = React.useRef<number | null>(null);
  const [openId, setOpenId] = React.useState<string | null>(sp.get('asset'));
  const [confirm, setConfirm] = React.useState<null | 'deleteForever' | 'emptyTrash'>(null);
  const q = useDebounced(query);

  const filters: AssetListFilters = {
    kind: tab === 'images' ? 'image' : tab === 'videos' ? 'video' : tab === 'audio' ? 'audio' : undefined,
    source: tab === 'uploads' ? 'upload' : source !== 'any' ? source : undefined,
    favorite: tab === 'favorites' || undefined,
    trash: tab === 'trash' || undefined,
    folderId: folder !== 'all' && folder !== 'unfiled' ? folder : undefined,
    unfiled: folder === 'unfiled' || undefined,
    q: q.trim() || undefined,
    since: since !== 'any' ? since : undefined,
    sort,
  };
  const list = useAssetList(filters);
  const items = React.useMemo(() => list.data?.items ?? [], [list.data]);
  const counts = list.data?.counts;
  const folders = useFolders().data?.items ?? [];

  // keep URL in sync (tab + folder) so the view is shareable / survives reloads
  React.useEffect(() => {
    const p = new URLSearchParams();
    if (tab !== 'all') p.set('tab', tab);
    if (folder !== 'all') p.set('folder', folder);
    const next = p.toString();
    const cur = new URLSearchParams(window.location.search);
    cur.delete('asset');
    if (next !== cur.toString()) router.replace(next ? `${pathname}?${next}` : pathname, { scroll: false });
  }, [tab, folder]); // eslint-disable-line react-hooks/exhaustive-deps

  // selection resets when the view changes
  const viewKey = JSON.stringify(filters);
  React.useEffect(() => { setSelected(new Set()); anchor.current = null; }, [viewKey]);
  // drop ids that disappeared (moved to trash etc.)
  React.useEffect(() => {
    setSelected((s) => { if (!s.size) return s; const ids = new Set(items.map((a) => a.id)); const n = new Set([...s].filter((id) => ids.has(id))); return n.size === s.size ? s : n; });
  }, [items]);

  const toggle = (index: number, e: React.MouseEvent | React.KeyboardEvent) => {
    const id = items[index].id;
    const from = anchor.current; // read before the (lazily run) state updater
    const range = e.shiftKey && from !== null && from !== index ? items.slice(Math.min(from, index), Math.max(from, index) + 1).map((a) => a.id) : null;
    setSelected((s) => {
      const n = new Set(s);
      if (range) range.forEach((x) => n.add(x));
      else if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
    anchor.current = index;
  };
  const allSelected = items.length > 0 && items.every((a) => selected.has(a.id));
  const selectAll = () => setSelected(allSelected ? new Set() : new Set(items.map((a) => a.id)));
  const sel = items.filter((a) => selected.has(a.id));

  // ------------------------------------------------------------------ actions
  const bulk = useAssetBulk();
  const patch = useAssetPatch();
  const share = useShareAssets();
  const run = (action: BulkAction, ids: string[], opts: { folderId?: string | null; folderName?: string; undo?: BulkAction } = {}) => {
    bulk.mutate({ ids, action, folderId: opts.folderId }, {
      onSuccess: (r) => {
        const n = r.affected;
        const msg = {
          favorite: t('toast.favorited', { n }), unfavorite: t('toast.unfavorited', { n }), trash: t('toast.trashed', { n }), restore: t('toast.restored', { n }),
          delete: t('toast.deleted', { n }), move: opts.folderId ? t('toast.moved', { n, folder: opts.folderName ?? '' }) : t('toast.movedOut', { n }),
        }[action];
        toast.success(msg, opts.undo ? { action: { label: t('toast.undo'), onClick: () => bulk.mutate({ ids, action: opts.undo! }) } } : undefined);
        if (action !== 'favorite' && action !== 'unfavorite') setSelected(new Set());
      },
      onError: () => toast.error(t('toast.error')),
    });
  };
  const download = async (assets: Asset[]) => {
    if (!assets.length) return;
    toast.message(assets.length > 3 ? t('toast.zip', { n: assets.length }) : t('toast.downloading', { n: assets.length }));
    await downloadSequential(assets.map((a) => ({ url: a.url, name: a.name })));
  };
  const copyShare = (ids: string[]) => share.mutate(ids, {
    onSuccess: async (r) => {
      const url = `${window.location.origin}/s/${r.token}`;
      await navigator.clipboard?.writeText(url).catch(() => {});
      toast.success(t('toast.shared'), isDemo ? { description: t('toast.sharedNote') } : undefined);
    },
    onError: () => toast.error(t('toast.error')),
  });

  // ------------------------------------------------------------------ uploads (button + drag & drop anywhere)
  const upload = useUploadAsset();
  const appeal = useAppealAction();
  const fileRef = React.useRef<HTMLInputElement>(null);
  const uploadFiles = async (files: File[]) => {
    const ok = files.filter((f) => /^(image|video|audio)\//.test(f.type));
    files.filter((f) => !ok.includes(f)).forEach((f) => toast.error(t('upload.unsupported', { name: f.name })));
    if (!ok.length) return;
    const id = toast.loading(t('upload.uploading', { n: ok.length }));
    const done: string[] = [];
    for (const f of ok) {
      try { done.push((await upload.mutateAsync(f)).id); }
      catch (e) { toast.error(e instanceof ApiClientError && e.code === 'file_too_large' ? t('upload.tooLarge', { name: f.name }) : t('upload.failed', { name: f.name, error: e instanceof Error ? e.message : '' }), { action: appeal(e) }); }
    }
    toast.dismiss(id);
    if (!done.length) return;
    const target = folder !== 'all' && folder !== 'unfiled' ? folders.find((x) => x.id === folder) : undefined;
    if (target) await bulk.mutateAsync({ ids: done, action: 'move', folderId: target.id }).catch(() => {});
    toast.success(t('upload.done', { n: done.length }));
    if (tab === 'trash' || tab === 'favorites') setTab('uploads');
  };
  const [dragging, setDragging] = React.useState(false);
  React.useEffect(() => {
    let depth = 0;
    const hasFiles = (e: DragEvent) => !!e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files');
    const enter = (e: DragEvent) => { if (!hasFiles(e)) return; e.preventDefault(); depth++; setDragging(true); };
    const over = (e: DragEvent) => { if (hasFiles(e)) e.preventDefault(); };
    const leave = (e: DragEvent) => { if (!hasFiles(e)) return; depth = Math.max(0, depth - 1); if (!depth) setDragging(false); };
    const drop = (e: DragEvent) => { if (!hasFiles(e)) return; e.preventDefault(); depth = 0; setDragging(false); void uploadFiles(Array.from(e.dataTransfer!.files)); };
    window.addEventListener('dragenter', enter); window.addEventListener('dragover', over); window.addEventListener('dragleave', leave); window.addEventListener('drop', drop);
    return () => { window.removeEventListener('dragenter', enter); window.removeEventListener('dragover', over); window.removeEventListener('dragleave', leave); window.removeEventListener('drop', drop); };
  }); // re-bind each render so the handler sees the current folder/tab

  const filtersActive = source !== 'any' || since !== 'any' || sort !== 'newest' || !!q.trim();
  const clearFilters = () => { setSource('any'); setSince('any'); setSort('newest'); setQuery(''); };
  const inTrash = tab === 'trash';
  const allFav = sel.length > 0 && sel.every((a) => a.favorite);

  const filterControls = (
    <>
      {tab !== 'uploads' && !inTrash ? (
        <Select ariaLabel={t('filters.source')} value={source} onValueChange={setSource} className="sm:w-40"
          options={[{ value: 'any', label: t('filters.sourceAll') }, { value: 'generation', label: t('filters.generated') }, { value: 'upload', label: t('filters.uploaded') }]} />
      ) : null}
      <Select ariaLabel={t('filters.date')} value={since} onValueChange={setSince} className="sm:w-40"
        options={[{ value: 'any', label: t('filters.any') }, { value: '7d', label: t('filters.d7') }, { value: '30d', label: t('filters.d30') }, { value: '90d', label: t('filters.d90') }]} />
      {!inTrash ? (
        <Select ariaLabel={t('filters.sort')} value={sort} onValueChange={setSort} className="sm:w-44"
          options={[{ value: 'newest', label: t('filters.newest') }, { value: 'oldest', label: t('filters.oldest') }, { value: 'name', label: t('filters.name') }, { value: 'size', label: t('filters.size') }]} />
      ) : null}
    </>
  );

  return (
    <div className="container-page py-8 md:py-10" data-testid="assets-page">
      <PageHeader title={t('title')} subtitle={t('subtitle')} actions={
        <>
          <input ref={fileRef} type="file" multiple accept="image/*,video/*,audio/*" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => { const f = Array.from(e.target.files ?? []); e.target.value = ''; void uploadFiles(f); }} />
          <Button variant="secondary" onClick={() => fileRef.current?.click()} disabled={upload.isPending} data-testid="asset-upload"><Upload />{t('upload.button')}</Button>
        </>
      } />

      <div className="mt-6 lg:grid lg:grid-cols-[220px_1fr] lg:gap-8">
        <aside className="lg:sticky lg:top-20 lg:self-start"><FolderNav value={folder} onChange={setFolder} allCount={counts?.all} /></aside>

        <div className="mt-4 min-w-0 lg:mt-0">
          <Tabs value={tab} onChange={setTab} layoutId="assets-tabs" items={TABS.map((k) => ({ value: k, label: t(`tabs.${k}`), count: counts?.[countKey[k]] }))} />

          <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <div className="relative min-w-0 flex-1 sm:min-w-[220px]">
              <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-text-muted" aria-hidden />
              <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('search')} aria-label={t('search')}
                className="h-10 w-full rounded-md border border-line bg-surface-2 ps-9 pe-3 t-body text-text outline-none placeholder:text-text-muted focus:border-ultra" data-testid="asset-search" />
            </div>
            <div className="hidden gap-2 sm:flex">{filterControls}</div>
            <Button variant="outline" className="sm:hidden" aria-expanded={showFilters} onClick={() => setShowFilters((v) => !v)}><SlidersHorizontal />{t('filters.toggle')}</Button>
            {showFilters ? <div className="grid gap-2 sm:hidden">{filterControls}</div> : null}
          </div>

          <div className="mt-3 flex min-h-10 flex-wrap items-center gap-x-4 gap-y-2">
            <label className="inline-flex items-center gap-2 t-label text-text-muted">
              <input type="checkbox" checked={allSelected} ref={(el) => { if (el) el.indeterminate = selected.size > 0 && !allSelected; }} onChange={selectAll} disabled={!items.length}
                className="size-4 accent-[var(--ultra)]" data-testid="asset-select-all" />
              {selected.size ? t('select.selected', { n: selected.size }) : t('select.all')}
            </label>
            <span className="t-caption text-text-muted" aria-live="polite">{list.data ? t('filters.results', { n: list.data.total }) : ''}</span>
            {filtersActive ? <Button variant="link" size="sm" onClick={clearFilters}>{t('filters.clear')}</Button> : null}
            <span className="hidden t-caption text-text-muted md:inline">{t('select.hint')}</span>
            {inTrash && items.length ? <Button variant="danger" size="sm" className="ms-auto" onClick={() => setConfirm('emptyTrash')} data-testid="empty-trash"><Trash2 />{t('trash.empty')}</Button> : null}
          </div>
          {inTrash ? <p className="mt-2 rounded-md bg-surface-1 px-3 py-2 t-caption text-text-muted" role="note">{t('trash.notice')}</p> : null}

          <div className="mt-4">
            {list.isLoading ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">{Array.from({ length: 10 }).map((_, i) => <Skeleton key={i} className="aspect-square" />)}</div>
            ) : items.length === 0 ? (
              <EmptyState
                title={filtersActive ? t('empty.filtered') : inTrash ? t('empty.trashTitle') : tab === 'favorites' ? t('empty.favTitle') : t('empty.title')}
                description={filtersActive ? undefined : inTrash ? t('empty.trashBody') : tab === 'favorites' ? t('empty.favBody') : t('empty.body')}
                action={filtersActive ? <Button variant="secondary" onClick={clearFilters}>{t('filters.clear')}</Button> : !inTrash ? (
                  <div className="flex flex-wrap justify-center gap-2">
                    <Button variant="secondary" onClick={() => fileRef.current?.click()}><Upload />{t('upload.button')}</Button>
                    <Button asChild variant="ghost"><Link href="/app/image">{t('empty.create')}</Link></Button>
                  </div>
                ) : undefined}
              />
            ) : (
              <div className={cn('grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5', list.isPlaceholderData && 'opacity-60')} data-testid="asset-grid">
                {items.map((a, i) => (
                  <AssetCard key={a.id} a={a} selected={selected.has(a.id)} selecting={selected.size > 0}
                    onToggle={(e) => toggle(i, e)} onOpen={() => setOpenId(a.id)}
                    onFavorite={() => patch.mutate({ id: a.id, favorite: !a.favorite })} />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* bulk action bar */}
      <AnimatePresence>
        {selected.size > 0 && (
          <motion.div role="toolbar" aria-label={t('bulk.label')} initial={{ y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 24, opacity: 0 }} transition={{ duration: 0.16 }}
            className="fixed inset-x-3 bottom-3 z-40 mx-auto flex max-w-3xl flex-wrap items-center gap-1 rounded-lg border border-line bg-surface-3 p-2 shadow-pop sm:bottom-6" data-testid="bulk-bar">
            <span className="px-2 t-label text-text">{t('select.selected', { n: selected.size })}</span>
            <div className="flex flex-1 flex-wrap items-center justify-end gap-1">
              {inTrash ? (
                <>
                  <Button variant="ghost" size="sm" onClick={() => run('restore', [...selected])} data-testid="bulk-restore"><RotateCcw />{t('bulk.restore')}</Button>
                  <Button variant="danger" size="sm" onClick={() => setConfirm('deleteForever')} data-testid="bulk-delete-forever"><Trash2 />{t('bulk.deleteForever')}</Button>
                </>
              ) : (
                <>
                  <Button variant="ghost" size="sm" onClick={() => download(sel)} data-testid="bulk-download"><Download /><span className="max-sm:sr-only">{t('bulk.download')}</span></Button>
                  <Menu>
                    <MenuTrigger asChild><Button variant="ghost" size="sm" data-testid="bulk-move"><FolderInput /><span className="max-sm:sr-only">{t('bulk.move')}</span></Button></MenuTrigger>
                    <MenuContent align="center" side="top">
                      <MenuLabel>{t('bulk.moveTo')}</MenuLabel>
                      {folders.map((f) => <MenuItem key={f.id} onSelect={() => run('move', [...selected], { folderId: f.id, folderName: f.name })} data-testid="bulk-move-target">{f.name}</MenuItem>)}
                      <MenuSeparator />
                      <MenuItem onSelect={() => run('move', [...selected], { folderId: null })}><FolderMinus />{t('bulk.noFolder')}</MenuItem>
                    </MenuContent>
                  </Menu>
                  {isDemo ? <Button variant="ghost" size="sm" onClick={() => copyShare([...selected])} data-testid="bulk-share"><Link2 /><span className="max-sm:sr-only">{t('bulk.share')}</span></Button> : null}
                  <Button variant="ghost" size="sm" onClick={() => run(allFav ? 'unfavorite' : 'favorite', [...selected])} data-testid="bulk-favorite">
                    {allFav ? <HeartOff /> : <Heart />}<span className="max-sm:sr-only">{allFav ? t('bulk.unfavorite') : t('bulk.favorite')}</span>
                  </Button>
                  <Button variant="danger" size="sm" onClick={() => run('trash', [...selected], { undo: 'restore' })} data-testid="bulk-delete"><Trash2 /><span className="max-sm:sr-only">{t('bulk.delete')}</span></Button>
                </>
              )}
              <button type="button" onClick={() => setSelected(new Set())} className="grid size-8 place-items-center rounded-sm text-text-muted hover:bg-surface-2 hover:text-text" aria-label={t('select.clear')}><X className="size-4" /></button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* drop overlay */}
      <AnimatePresence>
        {dragging && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.12 }} className="pointer-events-none fixed inset-0 z-50 grid place-items-center bg-scrim p-6 backdrop-blur-sm" data-testid="drop-overlay">
            <div className="flex w-full max-w-md flex-col items-center gap-3 rounded-lg border-2 border-dashed border-text-muted bg-surface-1 p-10 text-center">
              <UploadCloud className="size-10 text-text" />
              <p className="t-display-m text-text">{t('upload.drop')}</p>
              <p className="t-caption text-text-muted">{t('upload.dropHint')}</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AssetDrawer id={openId} onOpenChange={(v) => !v && setOpenId(null)} />
      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(v) => !v && setConfirm(null)}
        title={confirm === 'emptyTrash' ? t('trash.emptyTitle') : t('trash.confirmTitle', { n: selected.size })}
        description={confirm === 'emptyTrash' ? t('trash.emptyBody', { n: items.length }) : t('trash.confirmBody')}
        confirmLabel={confirm === 'emptyTrash' ? t('trash.empty') : t('bulk.deleteForever')}
        cancelLabel={tc('cancel')}
        danger
        pending={bulk.isPending}
        onConfirm={() => { run('delete', confirm === 'emptyTrash' ? items.map((a) => a.id) : [...selected]); setConfirm(null); }}
      />
    </div>
  );
}
