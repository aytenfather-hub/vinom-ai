'use client';
import { sectionSoon } from '@/config/availability';
import { REAL_ADS } from './types';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronDown, Film, Heart, Home, LayoutGrid, Link2, Loader2, PanelLeftClose, PanelLeftOpen, Plus, ScanSearch } from 'lucide-react';
import { toast } from 'sonner';
import { Link, usePathname, useRouter } from '@/i18n/navigation';
import { Tooltip } from '@/components/ui/menu';
import { Skeleton } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { useCreateMProject, useMProjects } from './api';

type NavItem = { href: string; key: string; icon: React.ReactNode; exact?: boolean };

/** Marketing Studio shell: own left sidebar (desktop) / top drawer (mobile) + content. */
export function MarketingShell({ children }: { children: React.ReactNode }) {
  const t = useTranslations('mstudio');
  const pathname = usePathname();
  const router = useRouter();
  const projects = useMProjects();
  const create = useCreateMProject();
  const inProject = pathname.startsWith('/app/marketing/projects/');
  const [collapsedPref, setCollapsedPref] = React.useState<boolean | null>(null);
  const collapsed = collapsedPref ?? inProject;
  const [drawer, setDrawer] = React.useState(false);
  React.useEffect(() => setDrawer(false), [pathname]);
  React.useEffect(() => setCollapsedPref(null), [inProject]);

  const main: NavItem[] = [
    { href: '/app/marketing', key: 'home', icon: <Home />, exact: true },
    { href: '/app/marketing/generations', key: 'generations', icon: <LayoutGrid /> },
    { href: '/app/marketing/favorites', key: 'favorites', icon: <Heart /> },
  ];
  const tools: NavItem[] = [
    { href: '/app/marketing/url-to-ad', key: 'urlToAd', icon: <Link2 /> },
    { href: '/app/marketing/ad-reference', key: 'adReference', icon: <ScanSearch /> },
  ];
  const isActive = (it: NavItem) => (it.exact ? pathname === it.href : pathname.startsWith(it.href));
  const current = [...main, ...tools].find(isActive);
  const currentProject = projects.data?.find((p) => pathname === `/app/marketing/projects/${p.id}`);

  const newProject = async () => {
    try {
      const p = await create.mutateAsync({});
      toast.success(t('shell.created'));
      router.push(`/app/marketing/projects/${p.id}`);
    } catch { toast.error(t('errors.generic')); }
  };

  const nav = (compact: boolean) => (
    <nav aria-label={t('shell.nav')} className="flex min-h-0 flex-1 flex-col gap-5">
      <ul className="flex flex-col gap-0.5">
        {main.map((it) => <li key={it.key}><NavLink it={it} label={t(`nav.${it.key}`)} active={isActive(it)} compact={compact} /></li>)}
      </ul>
      <div>
        {!compact && <div className="mb-1.5 px-3 t-caption font-semibold uppercase tracking-wide text-text-muted">{t('nav.tools')}</div>}
        <ul className="flex flex-col gap-0.5">
          {tools.map((it) => <li key={it.key}><NavLink it={it} label={t(`nav.${it.key}`)} active={isActive(it)} compact={compact} /></li>)}
        </ul>
      </div>
      <div className="flex min-h-0 flex-1 flex-col">
        {!compact && (
          <div className="mb-1.5 flex items-center justify-between px-3">
            <span className="t-caption font-semibold uppercase tracking-wide text-text-muted">{t('nav.projects')}</span>
            <span className="font-mono text-[11px] text-text-muted">{projects.data?.length ?? ''}</span>
          </div>
        )}
        <Tip on={compact} content={t('nav.newProject')}>
          <button type="button" onClick={newProject} disabled={REAL_ADS || create.isPending} title={REAL_ADS ? t('soonProjects') : undefined} data-testid="mstudio-new-project"
            className={cn('mb-1 flex h-10 items-center gap-2.5 rounded-md border border-dashed border-line text-text-muted hover:bg-surface-2 hover:text-text disabled:opacity-60 [&_svg]:size-4', compact ? 'justify-center' : 'px-3')}
            aria-label={t('nav.newProject')}>
            {create.isPending ? <Loader2 className="animate-spin" /> : <Plus />}
            {!compact && <span className="t-label">{t('nav.newProject')}</span>}
          </button>
        </Tip>
        <ul className="no-scrollbar flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto" data-testid="mstudio-project-list">
          {projects.isLoading && Array.from({ length: 3 }).map((_, i) => <li key={i}><Skeleton className="h-10 rounded-md" /></li>)}
          {projects.data?.map((p) => {
            const active = pathname === `/app/marketing/projects/${p.id}`;
            return (
              <li key={p.id}>
                <Tip on={compact} content={p.name}>
                  <Link href={`/app/marketing/projects/${p.id}`} aria-current={active ? 'page' : undefined}
                    className={cn('flex h-10 items-center gap-2.5 rounded-md t-label transition-colors', compact ? 'justify-center' : 'px-2', active ? 'bg-surface-3 text-text' : 'text-text-muted hover:bg-surface-2 hover:text-text')}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {p.coverUrl ? <img src={p.coverUrl} alt="" className="size-6 shrink-0 rounded-[6px] object-cover" /> : <Film className="size-4" />}
                    {!compact && <span className="truncate">{p.name}</span>}
                  </Link>
                </Tip>
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
      {/* Desktop sidebar */}
      <aside className={cn('sticky top-14 hidden h-[calc(100dvh-56px)] shrink-0 flex-col border-e border-line bg-surface-1 p-3 transition-[width] duration-200 lg:flex', collapsed ? 'w-[68px]' : 'w-60')} data-testid="mstudio-sidebar">
        <div className={cn('mb-4 flex items-center gap-2', collapsed ? 'justify-center' : 'justify-between ps-2')}>
          {!collapsed && <span className="truncate text-[13px] font-bold uppercase tracking-wide text-text">{t('shell.title')}</span>}
          <button type="button" onClick={() => setCollapsedPref(!collapsed)} className="grid size-9 place-items-center rounded-md text-text-muted hover:bg-surface-2 hover:text-text" aria-label={collapsed ? t('shell.expand') : t('shell.collapse')}>
            {collapsed ? <PanelLeftOpen className="size-4 rtl:-scale-x-100" /> : <PanelLeftClose className="size-4 rtl:-scale-x-100" />}
          </button>
        </div>
        {nav(collapsed)}
      </aside>

      {/* Mobile top drawer */}
      <div className="sticky top-14 z-30 border-b border-line bg-ink/95 backdrop-blur lg:hidden">
        <button type="button" onClick={() => setDrawer((v) => !v)} aria-expanded={drawer} className="flex h-12 w-full items-center gap-2 px-4 text-start" data-testid="mstudio-drawer-toggle">
          <span className="t-caption font-semibold uppercase tracking-wide text-text-muted">{t('shell.title')}</span>
          <span className="text-text-muted">/</span>
          <span className="min-w-0 flex-1 truncate t-label text-text">{currentProject?.name ?? (current ? t(`nav.${current.key}`) : t('nav.home'))}</span>
          <ChevronDown className={cn('size-4 text-text-muted transition-transform', drawer && 'rotate-180')} />
        </button>
        <AnimatePresence>
          {drawer && (
            <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.16 }}
              className="absolute inset-x-0 top-full flex max-h-[70dvh] flex-col border-b border-line bg-surface-1 p-3 shadow-pop">
              {nav(false)}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

function NavLink({ it, label, active, compact }: { it: NavItem; label: string; active: boolean; compact: boolean }) {
  const tc = useTranslations('common');
  return (
    <Tip on={compact} content={label}>
      <Link href={it.href} aria-current={active ? 'page' : undefined} aria-label={compact ? label : undefined}
        className={cn('relative flex h-10 items-center gap-2.5 rounded-md t-label transition-colors [&_svg]:size-4 [&_svg]:shrink-0', compact ? 'justify-center' : 'px-3', active ? 'bg-surface-3 text-text' : 'text-text-muted hover:bg-surface-2 hover:text-text')}>
        {active && <span className="absolute inset-y-2 start-0 w-0.5 rounded-full bg-ember" aria-hidden />}
        {it.icon}
        {!compact && <span className="truncate">{label}</span>}
        {!compact && sectionSoon(it.href) && <span className="ms-auto rounded-full bg-surface-3 px-1.5 py-px text-[10px] font-medium leading-4 text-text-muted" data-testid="nav-soon">{tc('comingSoon')}</span>}
      </Link>
    </Tip>
  );
}

function Tip({ on, content, children }: { on: boolean; content: string; children: React.ReactElement }) {
  return on ? <Tooltip content={content} side="right">{children}</Tooltip> : children;
}
