'use client';
import { DemoOnly } from '@/components/providers/demo-only';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { ExternalLink, Pencil, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input, Textarea, Field } from '@/components/ui/input';
import { Switch } from '@/components/ui/controls';
import { Skeleton } from '@/components/ui/card';
import { Tabs } from '@/components/ui/tabs';
import { ConfirmDialog, Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { GenArt } from '@/components/media/gen-art';
import { useAdmin, useAdminAction, type Announcement, type Banner, type ContentPost } from '@/lib/api/admin';
import { DataTable, DemoNote, ErrorState, Mono, PageHeader, When, type Column } from './kit';

type Data = { posts: ContentPost[]; banners: Banner[]; announcements: Announcement[] };
type Tab = 'blog' | 'changelog' | 'banners' | 'announcements';
type Editing =
  | { type: 'post'; item: ContentPost }
  | { type: 'banner'; item: Banner | null }
  | { type: 'announcement'; item: Announcement | null }
  | null;

export function ContentPage() {
  const t = useTranslations('admin.content');
  const ar = useLocale() === 'ar';
  const tc = useTranslations('admin.common');
  const q = useAdmin<Data>('content');
  const [tab, setTab] = React.useState<Tab>('blog');
  const [editing, setEditing] = React.useState<Editing>(null);
  const [del, setDel] = React.useState<{ id: string; label: string } | null>(null);
  const patch = useAdminAction<{ id: string; body: Record<string, unknown> }>((v) => ({ path: `content/${v.id}`, method: 'PATCH', body: v.body }));
  const remove = useAdminAction<string>((id) => ({ path: `content/${id}`, method: 'DELETE' }), { success: t('deleted') });
  const d = q.data;

  const postCols: Column<ContentPost>[] = [
    { key: 'title', header: t('col.title'), cell: (p) => <span className="block min-w-0"><span className="flex items-center gap-1.5 t-label">{ar ? p.titleAr : p.title}<DemoNote /></span><span className="line-clamp-1 t-caption text-text-muted">{ar ? p.summaryAr : p.summary}</span></span> },
    { key: 'date', header: tc('date'), cell: (p) => <When iso={p.date} /> },
    { key: 'pub', header: t('col.published'), cell: (p) => <Switch checked={p.published} onCheckedChange={(v) => patch.mutate({ id: p.id, body: { published: v } })} aria-label={t('togglePublished', { title: ar ? p.titleAr : p.title })} /> },
    { key: 'edit', header: <span className="sr-only">{tc('actions')}</span>, cell: (p) => <Button size="icon-sm" variant="ghost" onClick={() => setEditing({ type: 'post', item: p })} aria-label={tc('edit')}><Pencil /></Button> },
  ];

  return (
    <div>
      <PageHeader
        title={t('title')}
        description={t('subtitle')}
        actions={tab === 'banners' ? <Button variant="secondary" onClick={() => setEditing({ type: 'banner', item: null })} data-testid="banner-new"><Plus />{t('newBanner')}</Button>
          : tab === 'announcements' ? <Button variant="secondary" onClick={() => setEditing({ type: 'announcement', item: null })} data-testid="announcement-new"><Plus />{t('newAnnouncement')}</Button> : null}
      />
      <Tabs className="mb-4" value={tab} onChange={setTab} layoutId="content-tabs" items={[
        { value: 'blog', label: t('tabs.blog'), count: d?.posts.filter((p) => p.kind === 'blog').length },
        { value: 'changelog', label: t('tabs.changelog'), count: d?.posts.filter((p) => p.kind === 'changelog').length },
        { value: 'banners', label: t('tabs.banners'), count: d?.banners.length },
        { value: 'announcements', label: t('tabs.announcements'), count: d?.announcements.length },
      ]} />
      {q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : null}
      {(tab === 'blog' || tab === 'changelog') ? (
        <>
          <DataTable columns={postCols} rows={d?.posts.filter((p) => p.kind === tab)} rowKey={(p) => p.id} loading={q.isLoading} minWidth={640} />
          <DemoOnly><p className="mt-3 t-caption text-text-muted">{t('postsNote')}</p></DemoOnly>
        </>
      ) : null}
      {tab === 'banners' ? (
        !d ? <Skeleton className="h-48 rounded-lg" /> : (
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" data-testid="banner-list">
            {d.banners.map((b) => (
              <li key={b.id} className="overflow-hidden rounded-lg border border-line bg-surface-1">
                <GenArt seed={b.seed} className="aspect-[16/6] w-full" rounded={false} />
                <div className="flex flex-col gap-2 p-3">
                  <p className="t-label">{b.title}</p>
                  <Mono className="inline-flex items-center gap-1 truncate"><ExternalLink className="size-3" />{b.href}</Mono>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <label className="flex items-center gap-2 t-caption text-text-muted"><Switch checked={b.active} onCheckedChange={(v) => patch.mutate({ id: b.id, body: { active: v } })} aria-label={t('toggleActive', { title: b.title })} />{b.active ? t('active') : t('inactive')}</label>
                    <span className="flex gap-1">
                      <Button size="icon-sm" variant="ghost" onClick={() => setEditing({ type: 'banner', item: b })} aria-label={tc('edit')}><Pencil /></Button>
                      <Button size="icon-sm" variant="ghost" onClick={() => setDel({ id: b.id, label: b.title })} aria-label={tc('delete')}><Trash2 /></Button>
                    </span>
                  </div>
                </div>
              </li>
            ))}
            {!d.banners.length ? <li className="t-body text-text-muted">{t('empty')}</li> : null}
          </ul>
        )
      ) : null}
      {tab === 'announcements' ? (
        !d ? <Skeleton className="h-32 rounded-lg" /> : (
          <ul className="flex flex-col gap-2">
            {d.announcements.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-3 rounded-lg border border-line bg-surface-1 p-3">
                <Switch checked={a.active} onCheckedChange={(v) => patch.mutate({ id: a.id, body: { active: v } })} aria-label={t('toggleActive', { title: a.text })} />
                <p className="min-w-0 flex-1 t-body">{a.text}</p>
                <span className="flex gap-1">
                  <Button size="icon-sm" variant="ghost" onClick={() => setEditing({ type: 'announcement', item: a })} aria-label={tc('edit')}><Pencil /></Button>
                  <Button size="icon-sm" variant="ghost" onClick={() => setDel({ id: a.id, label: a.text })} aria-label={tc('delete')}><Trash2 /></Button>
                </span>
              </li>
            ))}
            {!d.announcements.length ? <li className="t-body text-text-muted">{t('empty')}</li> : null}
          </ul>
        )
      ) : null}
      <ContentDialog editing={editing} onClose={() => setEditing(null)} />
      <ConfirmDialog open={!!del} onOpenChange={(v) => !v && setDel(null)} title={t('deleteTitle')} description={del?.label} confirmLabel={tc('delete')} cancelLabel={tc('cancel')} danger pending={remove.isPending} onConfirm={() => del && remove.mutate(del.id, { onSuccess: () => setDel(null) })} />
    </div>
  );
}

function ContentDialog({ editing, onClose }: { editing: Editing; onClose: () => void }) {
  const t = useTranslations('admin.content');
  const ar = useLocale() === 'ar';
  const tc = useTranslations('admin.common');
  const [a, setA] = React.useState('');
  const [b, setB] = React.useState('');
  const [active, setActive] = React.useState(true);
  React.useEffect(() => {
    if (!editing) return;
    if (editing.type === 'post') { setA(ar ? editing.item.titleAr : editing.item.title); setB(ar ? editing.item.summaryAr : editing.item.summary); }
    else if (editing.type === 'banner') { setA(editing.item?.title ?? ''); setB(editing.item?.href ?? '/'); setActive(editing.item?.active ?? true); }
    else { setA(editing.item?.text ?? ''); setActive(editing.item?.active ?? true); }
  }, [editing, ar]);
  const save = useAdminAction<{ path: string; method: 'POST' | 'PATCH'; body: Record<string, unknown> }>((v) => v);
  const hrefOk = /^\/\S*$|^https:\/\/\S+$/.test(b.trim());
  const valid = a.trim().length >= 2 && (editing?.type !== 'banner' || hrefOk);
  const submit = () => {
    if (!editing || !valid) return;
    if (editing.type === 'post') return save.mutate({ path: `content/${editing.item.id}`, method: 'PATCH', body: { title: a.trim(), summary: b.trim(), locale: ar ? 'ar' : 'en' } }, { onSuccess: onClose });
    if (editing.type === 'banner') {
      const body = { title: a.trim(), href: b.trim(), active };
      return save.mutate(editing.item ? { path: `content/${editing.item.id}`, method: 'PATCH', body } : { path: 'content', method: 'POST', body: { type: 'banner', ...body } }, { onSuccess: onClose });
    }
    const body = { text: a.trim(), active };
    return save.mutate(editing.item ? { path: `content/${editing.item.id}`, method: 'PATCH', body } : { path: 'content', method: 'POST', body: { type: 'announcement', ...body } }, { onSuccess: onClose });
  };
  const title = !editing ? '' : editing.type === 'post' ? t('editPost') : editing.type === 'banner' ? (editing.item ? t('editBanner') : t('newBanner')) : editing.item ? t('editAnnouncement') : t('newAnnouncement');
  return (
    <Dialog open={!!editing} onOpenChange={(v) => !v && onClose()}>
      <DialogContent size="sm" data-testid="content-dialog">
        <form className="flex min-h-0 flex-1 flex-col" onSubmit={(e) => { e.preventDefault(); submit(); }}>
          <DialogHeader><DialogTitle>{title}</DialogTitle></DialogHeader>
          <DialogBody className="grid gap-3">
            {editing?.type === 'announcement' ? (
              <Field label={t('fields.text')}><Textarea rows={3} value={a} onChange={(e) => setA(e.target.value)} maxLength={200} data-testid="content-text" /></Field>
            ) : (
              <Field label={t('fields.title')}><Input value={a} onChange={(e) => setA(e.target.value)} maxLength={140} data-testid="content-title" /></Field>
            )}
            {editing?.type === 'post' ? <Field label={t('fields.summary')}><Textarea rows={3} value={b} onChange={(e) => setB(e.target.value)} maxLength={300} /></Field> : null}
            {editing?.type === 'banner' ? <Field label={t('fields.href')} hint={t('fields.hrefHint')} error={b && !hrefOk ? t('fields.hrefError') : undefined}><Input value={b} onChange={(e) => setB(e.target.value)} dir="ltr" className="font-mono" maxLength={200} /></Field> : null}
            {editing && editing.type !== 'post' ? <label className="flex items-center justify-between rounded-md bg-surface-2 px-3 py-2.5 t-label">{t('active')}<Switch checked={active} onCheckedChange={setActive} /></label> : null}
          </DialogBody>
          <DialogFooter>
            <Button variant="ghost" onClick={onClose}>{tc('cancel')}</Button>
            <Button type="submit" variant="secondary" disabled={!valid || save.isPending} data-testid="content-save">{save.isPending ? tc('saving') : tc('save')}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
