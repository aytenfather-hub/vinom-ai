'use client';
import { StillThumb } from '@/components/ui/still-thumb';
import { DemoOnly, useIsDemo } from '@/components/providers/demo-only';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { AnimatePresence } from 'motion/react';
import { toast } from 'sonner';
import { ArrowLeft, Check, ExternalLink, MinusCircle, Pencil, Plus, Search, Trash2, UserPlus, X } from 'lucide-react';
import { Link, useRouter } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { Badge, DemoTag } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/card';
import { Select } from '@/components/ui/controls';
import { Avatar } from '@/components/ui/avatar';
import { EmptyState } from '@/components/ui/empty-state';
import { ConfirmDialog, Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Field, Input, Textarea } from '@/components/ui/input';
import { MediaTile } from '@/components/media/media-tile';
import { FailedTile, Lightbox, PendingTile, genCaption } from '@/components/studio/result-card';
import { actionsFor } from '@/components/history/history-view';
import { ApiClientError } from '@/lib/api/client';
import { useGenerations, useMe } from '@/lib/api/hooks';
import { useProject, useProjectMutations, type MemberView, type ProjectSummary } from '@/lib/api/library';
import { cn, fmtDate, fmtRelative } from '@/lib/utils';
import type { Generation } from '@/lib/types';
import { kindIcon } from './projects-view';
import { hiddenSection } from '@/config/availability';

export function ProjectDetail({ id }: { id: string }) {
  const t = useTranslations('projects');
  const tc = useTranslations('common');
  const locale = useLocale();
  const router = useRouter();
  const q = useProject(id);
  const me = useMe().data;
  const m = useProjectMutations(id);
  const [editing, setEditing] = React.useState(false);
  const [adding, setAdding] = React.useState(false);
  const [del, setDel] = React.useState(false);
  const [open, setOpen] = React.useState<Generation | null>(null);

  if (q.isError) {
    return <div className="container-page py-16"><EmptyState title={tc('error')} action={<Button asChild variant="secondary"><Link href="/app/projects">{t('detail.back')}</Link></Button>} /></div>;
  }
  if (!q.data) return <div className="container-page space-y-4 py-10"><Skeleton className="h-10 w-64" /><Skeleton className="h-5 w-96 max-w-full" /><Skeleton className="h-64" /></div>;

  const { project: p, generations } = q.data;
  const canEdit = p.role === 'owner' || p.role === 'editor';
  const myId = me?.user.id;
  const author = (g: Generation) => p.members.find((x) => x.userId === g.userId);

  return (
    <div className="container-page py-8 md:py-10" data-testid="project-detail" data-role={p.role}>
      <Link href="/app/projects" className="inline-flex h-10 items-center gap-1.5 t-label text-text-muted hover:text-text"><ArrowLeft className="size-4 rtl:-scale-x-100" />{t('detail.back')}</Link>

      <header className="mt-2 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="gap-1.5 [&_svg]:size-3">{kindIcon[p.kind]}{t(`kinds.${p.kind}`)}</Badge>
            <Badge variant={p.role === 'owner' ? 'neutral' : 'pro'}>{t('detail.yourRole', { role: t(`roles.${p.role ?? 'viewer'}`) })}</Badge>
            {p.demo ? <DemoTag label={tc('demo')} /> : null}
          </div>
          <h1 className="[unicode-bidi:plaintext] rtl:text-right t-display-l break-words text-text">{p.name}</h1>
          {p.description ? <p className="[unicode-bidi:plaintext] rtl:text-right mt-2 max-w-2xl t-body-l text-text-muted">{p.description}</p> : null}
          <p className="mt-2 t-caption text-text-muted">{t('detail.created', { date: fmtDate(p.createdAt, locale) })} · {t('card.updated', { time: fmtRelative(p.updatedAt, locale) })}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {p.kind !== 'general' && !hiddenSection(p.href, me?.user.role === 'admin') ? <Button asChild variant="secondary"><Link href={p.href}><ExternalLink />{t(`detail.openStudio.${p.kind}`)}</Link></Button> : null}
          {canEdit ? <Button variant="outline" onClick={() => setEditing(true)} data-testid="project-edit"><Pencil />{t('detail.edit')}</Button> : null}
          {p.role === 'owner' ? <Button variant="danger" onClick={() => setDel(true)} data-testid="project-delete-btn"><Trash2 />{t('detail.delete')}</Button> : null}
        </div>
      </header>
      {p.role === 'viewer' ? <p className="mt-4 rounded-md bg-surface-1 px-3 py-2 t-caption text-text-muted" role="note">{t('detail.viewOnly')}</p> : null}

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_340px]">
        <section aria-labelledby="prj-gens" className="min-w-0">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 id="prj-gens" className="t-display-m text-text">{t('detail.generations')} <span className="font-mono text-[15px] text-text-muted">{generations.length}</span></h2>
            {canEdit ? <Button variant="secondary" size="sm" onClick={() => setAdding(true)} data-testid="project-add"><Plus />{t('detail.add')}</Button> : null}
          </div>
          {generations.length === 0 ? (
            <EmptyState title={t('detail.empty')} description={t('detail.emptyBody')} action={canEdit ? (
              <div className="flex flex-wrap justify-center gap-2">
                <Button variant="secondary" onClick={() => setAdding(true)}><Plus />{t('detail.add')}</Button>
                <Button asChild variant="ghost"><Link href="/app/image">{t('detail.createImage')}</Link></Button>
              </div>
            ) : undefined} />
          ) : (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3" data-testid="project-generations">
              {generations.map((g) => {
                const o = g.outputs[0];
                const mine = g.userId === myId;
                const who = author(g);
                return (
                  <li key={g.id} className="group relative" data-testid="project-gen">
                    {g.status === 'queued' || g.status === 'running' ? <PendingTile g={g} ratio="1:1" /> : g.status !== 'succeeded' || !o ? <FailedTile g={g} ratio="1:1" /> : (
                      <button type="button" onClick={() => setOpen(g)} className="block w-full overflow-hidden rounded-md focus-visible:ring-2 focus-visible:ring-ultra" aria-label={g.prompt || genCaption(g)}>
                        <MediaTile kind={o.kind} src={o.url} poster={o.thumbUrl} className="aspect-square" alt={g.prompt} />
                      </button>
                    )}
                    {mine && canEdit ? (
                      <button type="button" onClick={() => m.items.mutate({ generationIds: [g.id], action: 'remove' }, { onSuccess: () => toast.success(t('detail.removed')) })}
                        className="absolute end-1.5 top-1.5 grid size-8 place-items-center rounded-sm bg-scrim text-bone opacity-100 backdrop-blur-sm transition-opacity focus-visible:opacity-100 md:opacity-0 md:group-hover:opacity-100"
                        aria-label={t('detail.remove')} data-testid="project-gen-remove"><MinusCircle className="size-4" /></button>
                    ) : null}
                    <p className="[unicode-bidi:plaintext] rtl:text-right mt-1.5 truncate t-caption text-text">{g.prompt || genCaption(g)}</p>
                    <p className="flex items-center gap-1.5 truncate t-caption text-text-muted">
                      {who ? <Avatar seed={who.avatarSeed} name={who.displayName} size={16} /> : null}
                      <span className="truncate">{genCaption(g)}</span>
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <MembersPanel p={p} myId={myId} />
      </div>

      <AnimatePresence>
        {open && <Lightbox key="lb" g={open} onClose={() => setOpen(null)} actions={open.userId === myId ? actionsFor(open) : ['copy', 'download']} />}
      </AnimatePresence>
      {canEdit ? <EditDialog open={editing} onOpenChange={setEditing} p={p} /> : null}
      {canEdit ? <AddDialog open={adding} onOpenChange={setAdding} projectId={id} /> : null}
      <ConfirmDialog open={del} onOpenChange={setDel} title={t('detail.deleteTitle', { name: p.name })} description={t('detail.deleteBody')} confirmLabel={t('detail.delete')} cancelLabel={tc('cancel')} danger
        pending={m.remove.isPending} onConfirm={() => m.remove.mutate(id, { onSuccess: () => { toast.success(t('detail.deleted')); router.push('/app/projects'); } })} />
    </div>
  );
}

function MembersPanel({ p, myId }: { p: ProjectSummary; myId?: string }) {
  const t = useTranslations('projects');
  const tc = useTranslations('common');
  const m = useProjectMutations(p.id);
  const isOwner = p.role === 'owner';
  const isDemo = useIsDemo(); // inviting people to a project is not built for real accounts yet
  const [email, setEmail] = React.useState('');
  const [role, setRole] = React.useState<'viewer' | 'editor'>('viewer');
  const [error, setError] = React.useState<string | null>(null);
  const [removing, setRemoving] = React.useState<MemberView | null>(null);

  const invite = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const v = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) { setError(t('invite.invalid')); return; }
    m.invite.mutate({ email: v, role }, {
      onSuccess: () => { setEmail(''); toast.success(t('invite.sent', { email: v }), { description: t('invite.demoNote') }); },
      onError: (err) => setError(err instanceof ApiClientError && err.code === 'already_member' ? t('invite.exists') : err instanceof ApiClientError && err.code === 'invalid_email' ? t('invite.invalid') : tc('errorGeneric')),
    });
  };

  return (
    <aside aria-labelledby="prj-members" className="h-fit rounded-lg border border-line bg-surface-1 p-4 lg:sticky lg:top-20" data-testid="project-members">
      <h2 id="prj-members" className="t-label text-text">{t('detail.members')} <span className="font-mono text-text-muted">{p.members.length}</span></h2>
      <ul className="mt-3 space-y-1">
        {p.members.map((mem) => {
          const self = mem.userId && mem.userId === myId;
          return (
            <li key={mem.email} className="flex items-center gap-3 rounded-md py-1.5" data-testid="project-member" data-email={mem.email}>
              <Avatar seed={mem.avatarSeed} name={mem.displayName} size={32} className={mem.status === 'invited' ? 'opacity-60' : undefined} />
              <div className="min-w-0 flex-1">
                <p className="[unicode-bidi:plaintext] rtl:text-right truncate t-label text-text">{mem.displayName}{self ? <span className="text-text-muted"> · {t('member.you')}</span> : null}</p>
                <p className="truncate t-caption text-text-muted" dir="ltr">{mem.status === 'invited' ? t('member.pending') : mem.username ? `@${mem.username}` : isOwner ? mem.email : ''}{isOwner && mem.status === 'invited' ? ` · ${mem.email}` : ''}</p>
              </div>
              {isOwner && mem.role !== 'owner' ? (
                <>
                  <Select ariaLabel={t('member.role', { name: mem.displayName })} value={mem.role} className="h-9 w-[7.5rem] px-2 text-[13px]"
                    onValueChange={(v) => m.setRole.mutate({ email: mem.email, role: v as 'viewer' | 'editor' }, { onSuccess: () => toast.success(t('member.roleChanged')) })}
                    options={[{ value: 'viewer', label: t('roles.viewer') }, { value: 'editor', label: t('roles.editor') }]} />
                  <button type="button" onClick={() => setRemoving(mem)} className="grid size-9 shrink-0 place-items-center rounded-md text-text-muted hover:bg-surface-2 hover:text-danger"
                    aria-label={mem.status === 'invited' ? t('member.cancelInvite') : t('member.remove')} data-testid="member-remove"><X className="size-4" /></button>
                </>
              ) : (
                <Badge variant={mem.role === 'owner' ? 'neutral' : 'outline'}>{t(`roles.${mem.role}`)}</Badge>
              )}
            </li>
          );
        })}
      </ul>

      {isOwner && isDemo ? (
        <form onSubmit={invite} className="mt-4 space-y-2 border-t border-line pt-4" data-testid="invite-form" noValidate>
          <h3 className="flex items-center gap-2 t-label text-text"><UserPlus className="size-4" />{t('invite.title')}</h3>
          <Field error={error ?? undefined}>
            <label htmlFor="invite-email" className="sr-only">{t('invite.email')}</label>
            <Input id="invite-email" type="email" inputMode="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t('invite.emailPlaceholder')} dir="ltr" className="h-10" aria-invalid={!!error || undefined} data-testid="invite-email" />
          </Field>
          <div className="flex gap-2">
            <Select ariaLabel={t('invite.role')} value={role} onValueChange={(v) => setRole(v as 'viewer' | 'editor')} className="flex-1"
              options={[{ value: 'viewer', label: t('roles.viewer') }, { value: 'editor', label: t('roles.editor') }]} />
            <Button type="submit" variant="secondary" disabled={m.invite.isPending || !email.trim()} data-testid="invite-submit">{t('invite.submit')}</Button>
          </div>
          <DemoOnly><p className="t-caption text-text-muted">{t('invite.demoNote')}</p></DemoOnly>
        </form>
      ) : isOwner ? null : (
        <p className="mt-4 border-t border-line pt-4 t-caption text-text-muted">{t('invite.ownerOnly')}</p>
      )}

      <ConfirmDialog open={!!removing} onOpenChange={(v) => !v && setRemoving(null)} title={removing ? t('member.removeTitle', { name: removing.displayName }) : ''} description={t('member.removeBody')}
        confirmLabel={removing?.status === 'invited' ? t('member.cancelInvite') : t('member.remove')} cancelLabel={tc('cancel')} danger pending={m.removeMember.isPending}
        onConfirm={() => { if (!removing) return; const r = removing; m.removeMember.mutate(r.email, { onSuccess: () => { setRemoving(null); toast.success(t('member.removed', { name: r.displayName })); } }); }} />
    </aside>
  );
}

function EditDialog({ open, onOpenChange, p }: { open: boolean; onOpenChange: (v: boolean) => void; p: ProjectSummary }) {
  const t = useTranslations('projects');
  const tc = useTranslations('common');
  const m = useProjectMutations(p.id);
  const [name, setName] = React.useState(p.name);
  const [description, setDescription] = React.useState(p.description);
  React.useEffect(() => { if (open) { setName(p.name); setDescription(p.description); } }, [open, p.name, p.description]);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <form onSubmit={(e) => { e.preventDefault(); if (!name.trim()) return; m.update.mutate({ name: name.trim(), description: description.trim() }, { onSuccess: () => { onOpenChange(false); toast.success(t('detail.saved')); } }); }}>
          <DialogHeader><DialogTitle>{t('detail.edit')}</DialogTitle><DialogDescription className="sr-only">{t('detail.edit')}</DialogDescription></DialogHeader>
          <DialogBody className="space-y-4">
            <Field label={t('create.name')} htmlFor="edit-name"><Input id="edit-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} data-testid="project-edit-name" /></Field>
            <Field label={t('create.description')} htmlFor="edit-desc"><Textarea id="edit-desc" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} /></Field>
          </DialogBody>
          <DialogFooter>
            <Button variant="ghost" onClick={() => onOpenChange(false)}>{tc('cancel')}</Button>
            <Button type="submit" variant="secondary" className="border-transparent bg-text text-ink hover:bg-text hover:opacity-90" disabled={!name.trim() || m.update.isPending} data-testid="project-edit-save">{t('detail.save')}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function AddDialog({ open, onOpenChange, projectId }: { open: boolean; onOpenChange: (v: boolean) => void; projectId: string }) {
  const t = useTranslations('projects');
  const tc = useTranslations('common');
  const m = useProjectMutations(projectId);
  const [query, setQuery] = React.useState('');
  const [picked, setPicked] = React.useState<Set<string>>(new Set());
  const q = useGenerations({ status: 'succeeded', limit: 120 });
  React.useEffect(() => { if (open) { setPicked(new Set()); setQuery(''); } }, [open]);
  const items = (q.data?.items ?? []).filter((g) => g.outputs.length && (!query.trim() || g.prompt.toLowerCase().includes(query.trim().toLowerCase())));
  const toggle = (id: string) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg" data-testid="project-add-dialog">
        <DialogHeader><DialogTitle>{t('add.title')}</DialogTitle><DialogDescription>{t('add.body')}</DialogDescription></DialogHeader>
        <div className="px-5 pb-3">
          <div className="relative">
            <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-text-muted" aria-hidden />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('add.search')} aria-label={t('add.search')}
              className="h-10 w-full rounded-md border border-line bg-surface-2 ps-9 pe-3 t-body text-text outline-none placeholder:text-text-muted focus:border-ultra" />
          </div>
        </div>
        <DialogBody>
          {q.isLoading ? <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="aspect-square" />)}</div> : items.length === 0 ? (
            <p className="py-8 text-center t-body text-text-muted">{t('add.none')}</p>
          ) : (
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {items.map((g) => {
                const o = g.outputs[0];
                const inProject = g.projectId === projectId;
                const on = picked.has(g.id);
                return (
                  <li key={g.id}>
                    <button type="button" disabled={inProject} onClick={() => toggle(g.id)} aria-pressed={on} title={g.prompt}
                      className={cn('relative block w-full overflow-hidden rounded-md border-2 disabled:opacity-40', on ? 'border-ultra' : 'border-transparent')} data-testid="add-pick">
                      {o.kind === 'audio' ? <span className="grid aspect-square place-items-center bg-surface-2 t-caption text-text-muted">♪</span> : <StillThumb kind={o.kind} url={o.url} thumbUrl={o.thumbUrl} className="aspect-square w-full" />}
                      {on ? <span className="absolute start-1.5 top-1.5 grid size-6 place-items-center rounded-sm bg-ultra text-ink"><Check className="size-4" strokeWidth={3} /></span> : null}
                      {inProject ? <span className="absolute inset-x-1 bottom-1 rounded-sm bg-scrim px-1 py-0.5 text-center text-[10px] text-bone">{t('add.inProject')}</span> : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </DialogBody>
        <DialogFooter>
          <span className="me-auto t-caption text-text-muted">{picked.size ? tc('selected', { n: picked.size }) : ''}</span>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>{tc('cancel')}</Button>
          <Button variant="secondary" className="border-transparent bg-text text-ink hover:bg-text hover:opacity-90" disabled={!picked.size || m.items.isPending} data-testid="add-submit"
            onClick={() => m.items.mutate({ generationIds: [...picked], action: 'add' }, { onSuccess: (r) => { onOpenChange(false); toast.success(t('add.added', { n: r.affected })); } })}>
            {t('add.submit')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
