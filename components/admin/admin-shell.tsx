'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import {
  ArrowLeft, ChartBar, ClipboardCheck, DatabaseBackup, MessageCircleQuestion, Cpu, CreditCard, FileCheck2, Flag, LayoutDashboard, LifeBuoy, Menu as MenuIcon, Newspaper, ScrollText, ShieldAlert, Sparkles, Star, Tag, Users, Wand2, X,
} from 'lucide-react';
import { Link, usePathname } from '@/i18n/navigation';
import { Mark } from '@/components/brand/logo';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { SideSheet } from '@/components/ui/sheet';
import { LocaleSwitcher } from '@/components/layout/locale-switcher';
import { adminNav } from '@/config/nav';
import { cn } from '@/lib/utils';

type Section = (typeof adminNav)[number];
const icons: Record<Section, React.ComponentType<{ className?: string }>> = {
  dashboard: LayoutDashboard, users: Users, sources: ChartBar, welcome: MessageCircleQuestion, generations: Sparkles, moderation: ShieldAlert, reviews: Star, models: Cpu, presets: Wand2,
  plans: Tag, payments: CreditCard, orders: FileCheck2, readiness: ClipboardCheck, system: DatabaseBackup, content: Newspaper, flags: Flag, support: LifeBuoy, audit: ScrollText,
};
export const adminHref = (s: Section) => (s === 'dashboard' ? '/admin' : `/admin/${s}`);
const isActive = (pathname: string, s: Section) => {
  const href = adminHref(s);
  return s === 'dashboard' ? pathname === '/admin' : pathname === href || pathname.startsWith(`${href}/`);
};

function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const t = useTranslations('admin.nav');
  const pathname = usePathname();
  return (
    <nav className="flex flex-col gap-0.5 p-2" aria-label={t('label')}>
      {adminNav.map((s) => {
        const I = icons[s];
        const active = isActive(pathname, s);
        return (
          <Link
            key={s}
            href={adminHref(s)}
            onClick={onNavigate}
            aria-current={active ? 'page' : undefined}
            data-testid={`admin-nav-${s}`}
            className={cn(
              'relative flex h-10 items-center gap-3 rounded-md px-3 t-label transition-colors',
              active ? 'bg-surface-2 text-text' : 'text-text-muted hover:bg-surface-2 hover:text-text',
            )}
          >
            {active ? <span className="absolute inset-y-2 start-0 w-0.5 rounded-full bg-ember" aria-hidden /> : null}
            <I className="size-4 shrink-0" />
            {t(s)}
          </Link>
        );
      })}
    </nav>
  );
}

export function AdminShell({ children, admin }: { children: React.ReactNode; admin: { name: string; seed: string; email: string } }) {
  const t = useTranslations('admin');
  const pathname = usePathname();
  const [open, setOpen] = React.useState(false);
  React.useEffect(() => setOpen(false), [pathname]);
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-40 flex h-14 items-center gap-2 border-b border-line bg-ink/90 px-3 backdrop-blur-md md:px-4">
        <button type="button" className="grid size-10 place-items-center rounded-md hover:bg-surface-2 lg:hidden" onClick={() => setOpen(true)} aria-label={t('openMenu')} data-testid="admin-menu">
          <MenuIcon className="size-5" />
        </button>
        <Link href="/admin" className="flex items-center gap-2" aria-label={t('title')}>
          <Mark size={28} />
          <span className="font-display text-[13px] font-bold uppercase tracking-[0.18em] text-text">{t('title')}</span>
        </Link>
        <div className="ms-auto flex items-center gap-1.5">
          <LocaleSwitcher />
          <Button asChild variant="outline" size="sm" data-testid="admin-back-to-app">
            <Link href="/app"><ArrowLeft className="rtl:-scale-x-100" /><span className="max-sm:hidden">{t('backToApp')}</span></Link>
          </Button>
          <span className="ms-1 flex items-center gap-2" title={admin.email}>
            <Avatar seed={admin.seed} name={admin.name} size={30} />
            <span className="max-w-40 truncate t-label text-text-muted max-xl:hidden">{admin.name}</span>
          </span>
        </div>
      </header>
      <div className="flex min-h-0 flex-1">
        <aside className="sticky top-14 hidden h-[calc(100dvh-3.5rem)] w-60 shrink-0 overflow-y-auto border-e border-line bg-surface-1 lg:block">
          <NavList />
        </aside>
        <main id="main" className="min-w-0 flex-1 px-4 py-5 md:px-6 md:py-7">
          <div className="mx-auto w-full max-w-[1360px]">{children}</div>
        </main>
      </div>
      <SideSheet open={open} onOpenChange={setOpen} title={t('nav.label')} side="start">
        <div className="flex h-14 items-center justify-between border-b border-line px-4">
          <span className="flex items-center gap-2"><Mark size={24} /><span className="font-display text-[12px] font-bold uppercase tracking-[0.18em]">{t('title')}</span></span>
          <button type="button" onClick={() => setOpen(false)} className="grid size-10 place-items-center rounded-md hover:bg-surface-2" aria-label={t('closeMenu')}><X className="size-5" /></button>
        </div>
        <NavList onNavigate={() => setOpen(false)} />
      </SideSheet>
    </div>
  );
}
