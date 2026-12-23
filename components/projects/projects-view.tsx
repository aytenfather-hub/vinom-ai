'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Clapperboard, Layers, Megaphone, MoreHorizontal, Plus, Search, Settings2, Trash2, ExternalLink } from 'lucide-react';
import { Link, useRouter } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { Badge, DemoTag } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { PillTabs } from '@/components/ui/tabs';
import { Select } from '@/components/ui/controls';
import { ConfirmDialog, Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Field, Input, Textarea } from '@/components/ui/input';
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from '@/components/ui/menu';
import { GenArt } from '@/components/media/gen-art';
import { PageHeader } from '@/components/library/page-header';
import { useProjectMutations, useProjects, type ProjectSummary } from '@/lib/api/library';
import { fmtRelative } from '@/lib/utils';
import { MemberStack } from './member-stack';
import { useMe } from '@/lib/api/hooks';
import { hiddenSection } from '@/config/availability';

/**
 * Project kinds a customer can use: Marketing and Film projects open in studios that are staff-only for now
 * (config/availability STAFF_ONLY_SECTIONS), so customers only get general projects until those studios are ready.
 */
function useKinds() {
  const isAdmin = useMe().data?.user.role === 'admin';
  return (['general', 'marketing', 'film'] as const).filter((k) => k === 'general' || !hiddenSection(`/app/${k}`, isAdmin));
}
/** Where a project opens: its studio, or its own page while that studio is staff-only. */
function useProjectHref() {
  const isAdmin = useMe().data?.user.role === 'admin';
  return (p: ProjectSummary) => (hiddenSection(p.href, isAdmin) ? `/app/projects/${p.id}` : p.href);
}

import { useSessionState } from '@/lib/use-session-state';
type Kind = 'all' | 'general' | 'marketing' | 'film';
export const kindIcon = { general: <Layers />, marketing: <Megaphone />, film: <Clapperboard /> } as const;

export function ProjectsView() {
  const t = useTranslations('projects');
  const tc = useTranslations('common');
  const [kind, setKind] = useSessionState<Kind>('kind', 'all');
  const kinds = useKinds();
  const [query, setQuery] = React.useState('');
  const [creating, setCreating] = React.useState(false);
  const [del, setDel] = React.useState<ProjectSummary | null>(null);
  const list = useProjects({ kind: kind === 'all' ? undefined : kind });
  const m = useProjectMutations();
  const items = (list.data ?? []).filter((p) => !query.trim() || p.name.toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <div className="container-page py-8 md:py-10" data-testid="projects-page">
      <PageHeader title={t('title')} subtitle={t('subtitle')} actions={<Button variant="secondary" onClick={() => setCreating(true)} data-testid="project-new"><Plus />{t('new')}</Button>} />

      <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:items-center">
        <PillTabs value={kind} onChange={setKind} className="sm:w-auto" layoutId="prj-kind"
          items={(['all', ...kinds] as const).map((k) => ({ value: k, label: t(`kinds.${k}`) }))} />
        <div className="relative min-w-0 flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-text-muted" aria-hidden />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('search')} aria-label={t('search')}
            className="h-11 w-full rounded-md border border-line bg-surface-2 ps-9 pe-3 t-body text-text outline-none placeholder:text-text-muted focus:border-ultra" />
        </div>
      </div>

      <div className="mt-6">
        {list.isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="aspect-[4/3] rounded-lg" />)}</div>
        ) : items.length === 0 ? (
          <EmptyState title={query || kind !== 'all' ? t('empty.filtered') : t('empty.title')} description={query || kind !== 'all' ? undefined : t('empty.body')}
            action={<Button variant="secondary" onClick={() => setCreating(true)}><Plus />{t('new')}</Button>} />
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" data-testid="project-grid">
            {items.map((p) => <ProjectCard key={p.id} p={p} onDelete={() => setDel(p)} />)}
          </ul>
        )}
      </div>

      <CreateProjectDialog open={creating} onOpenChange={setCreating} />
      <ConfirmDialog open={!!del} onOpenChange={(v) => !v && setDel(null)} title={del ? t('detail.deleteTitle', { name: del.name }) : ''} description={t('detail.deleteBody')}
        confirmLabel={t('detail.delete')} cancelLabel={tc('cancel')} danger pending={m.remove.isPending}
        onConfirm={() => del && m.remove.mutate(del.id, { onSuccess: () => { setDel(null); toast.success(t('detail.deleted')); } })} />
    </div>
  );
}

function Cover({ p }: { p: ProjectSummary }) {
  const thumbs = p.thumbs.length ? p.thumbs : p.coverUrl ? [p.coverUrl] : [];
  if (!thumbs.length) return <GenArt seed={p.id} rounded={false} className="aspect-[16/10]" />;
  if (thumbs.length < 4) return <img src={thumbs[0]} alt="" className="aspect-[16/10] w-full object-cover" loading="lazy" />;
  return (
    <div className="grid aspect-[16/10] grid-cols-2 grid-rows-2 gap-0.5">
      {thumbs.slice(0, 4).map((u, i) => <img key={i} src={u} alt="" className="size-full object-cover" loading="lazy" />)}
    </div>
  );
}

function ProjectCard({ p, onDelete }: { p: ProjectSummary; onDelete: () => void }) {
  const t = useTranslations('projects');
  const tc = useTranslations('common');
  const locale = useLocale();
  const hrefOf = useProjectHref();
  const studio = hrefOf(p) === p.href;
  return (
    <li className="group relative flex flex-col overflow-hidden rounded-lg border border-line bg-surface-1 transition-colors focus-within:border-text-muted hover:border-text-muted" data-testid="project-card" data-id={p.id}>
      <div className="relative overflow-hidden bg-surface-2">
        <Cover p={p} />
        <span className="absolute start-2 top-2 inline-flex items-center gap-1.5 rounded-sm bg-scrim px-2 py-1 t-caption text-bone backdrop-blur-sm [&_svg]:size-3.5">{kindIcon[p.kind]}{t(`kinds.${p.kind}`)}</span>
        {p.demo ? <DemoTag className="absolute bottom-2 end-2" label={tc('demo')} /> : null}
      </div>
      <div className="flex-1 space-y-1 p-4">
        <h2 className="[unicode-bidi:plaintext] rtl:text-right truncate text-[16px] font-semibold text-text">
          {/* stretched link: the whole card is clickable, the menu stays separately focusable */}
          <Link href={hrefOf(p)} className="focus-visible:outline-none after:absolute after:inset-0 after:content-['']" data-testid="project-link">{p.name}</Link>
        </h2>
        <p className="[unicode-bidi:plaintext] rtl:text-right line-clamp-1 min-h-[1.4em] t-caption text-text-muted">{p.description}</p>
      </div>
      <div className="flex items-center justify-between gap-2 border-t border-line py-2 pe-2 ps-4">
        <span className="min-w-0 truncate t-caption text-text-muted">{t('card.items', { n: p.generationCount })} · {t('card.updated', { time: fmtRelative(p.updatedAt, locale) })}</span>
        <span className="flex shrink-0 items-center gap-2">
          {p.role !== 'owner' ? <Badge variant="pro">{t('card.shared')}</Badge> : null}
          <MemberStack members={p.members} size={24} />
          <Menu>
            <MenuTrigger className="relative z-10 grid size-10 place-items-center rounded-md text-text-muted hover:bg-surface-2 hover:text-text" aria-label={t('card.actions', { name: p.name })} data-testid="project-menu">
              <MoreHorizontal className="size-4" />
            </MenuTrigger>
            <MenuContent>
              <MenuItem asChild><Link href={hrefOf(p)}><ExternalLink />{p.kind === 'general' || !studio ? t('card.open') : t(`card.openIn.${p.kind}`)}</Link></MenuItem>
              <MenuItem asChild><Link href={`/app/projects/${p.id}`} data-testid="project-manage"><Settings2 />{t('card.manage')}</Link></MenuItem>
              {p.role === 'owner' ? (<><MenuSeparator /><MenuItem onSelect={onDelete} className="text-danger" data-testid="project-delete"><Trash2 className="!text-danger" />{t('detail.delete')}</MenuItem></>) : null}
            </MenuContent>
          </Menu>
        </span>
      </div>
    </li>
  );
}

export function CreateProjectDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const t = useTranslations('projects');
  const tc = useTranslations('common');
  const router = useRouter();
  const m = useProjectMutations();
  const [name, setName] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [kind, setKind] = React.useState<'general' | 'marketing' | 'film'>('general');
  const kinds = useKinds();
  React.useEffect(() => { if (open) { setName(''); setDescription(''); setKind('general'); } }, [open]);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    m.create.mutate({ name: name.trim(), description: description.trim() || undefined, kind }, {
      onSuccess: (p) => { onOpenChange(false); toast.success(t('create.created', { name: p.name })); router.push(`/app/projects/${p.id}`); },
      onError: () => toast.error(tc('errorGeneric')),
    });
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm" data-testid="project-create-dialog">
        <form onSubmit={submit}>
          <DialogHeader><DialogTitle>{t('create.title')}</DialogTitle><DialogDescription>{t('subtitle')}</DialogDescription></DialogHeader>
          <DialogBody className="space-y-4">
            <Field label={t('create.name')} htmlFor="prj-name">
              <Input id="prj-name" value={name} onChange={(e) => setName(e.target.value)} placeholder={t('create.namePlaceholder')} maxLength={80} autoFocus data-testid="project-name" />
            </Field>
            <Field label={t('create.description')} htmlFor="prj-desc">
              <Textarea id="prj-desc" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder={t('create.descriptionPlaceholder')} maxLength={500} />
            </Field>
            {kinds.length > 1 ? (
              <Field label={t('create.kind')}>
                <Select ariaLabel={t('create.kind')} value={kind} onValueChange={(v) => setKind(v as typeof kind)}
                  options={kinds.map((k) => ({ value: k, label: t(`kinds.${k}`) }))} />
              </Field>
            ) : null}
          </DialogBody>
          <DialogFooter>
            <Button variant="ghost" onClick={() => onOpenChange(false)}>{tc('cancel')}</Button>
            <Button type="submit" variant="secondary" className="border-transparent bg-text text-ink hover:bg-text hover:opacity-90" disabled={!name.trim() || m.create.isPending} data-testid="project-create-submit">{t('create.submit')}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
