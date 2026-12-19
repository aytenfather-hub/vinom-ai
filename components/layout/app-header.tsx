'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { motion } from 'motion/react';
import { ChevronDown, FolderOpen, Menu as MenuIcon, Search, Bot, Layers, Clock, Bell, Settings, X } from 'lucide-react';
import { Link, usePathname } from '@/i18n/navigation';
import { Wordmark, Mark } from '@/components/brand/logo';
import { Button } from '@/components/ui/button';
import { Kbd } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@/components/ui/menu';
import { SideSheet } from '@/components/ui/sheet';
import { appMore, appNav } from '@/config/nav';
import { sectionSoon } from '@/config/availability';
import { useUi } from '@/lib/stores/ui';
import { useMe } from '@/lib/api/hooks';
import { cn } from '@/lib/utils';
import { spring } from '@/lib/motion';
import { CreditBalance } from '@/components/credits/credit-balance';
import { UserMenu } from './user-menu';
import { NotificationsBell } from './notifications-bell';
import { LocaleSwitcher } from './locale-switcher';

const moreIcons = { agent: Bot, projects: Layers, history: Clock, assets: FolderOpen, notifications: Bell, settings: Settings } as const;

export function isActive(pathname: string, href: string) {
  if (href === '/app') return pathname === '/app';
  return pathname === href || pathname.startsWith(href + '/');
}

export function AppHeader() {
  const t = useTranslations('nav');
  const tc = useTranslations('common');
  const locale = useLocale();
  const pathname = usePathname();
  const openModal = useUi((s) => s.openModal);
  const { data: me } = useMe();
  const [open, setOpen] = React.useState(false);
  React.useEffect(() => setOpen(false), [pathname]);
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-ink/90 backdrop-blur-md">
      <div className="flex h-14 items-center gap-2 px-3 md:px-4">
        <button type="button" className="grid size-9 place-items-center rounded-md hover:bg-surface-2 lg:hidden" onClick={() => setOpen(true)} aria-label={t('openMenu')} data-testid="mobile-menu">
          <MenuIcon className="size-5" />
        </button>
        <Link href="/app" className="flex shrink-0 items-center" aria-label="VINOM AI">
          <Mark size={28} className="2xl:hidden" />
          <Wordmark locale={locale} height={24} className="max-2xl:hidden" />
        </Link>
        <nav className="no-scrollbar ms-2 hidden min-w-0 flex-1 items-center overflow-x-auto lg:flex" aria-label={t('main')}>
          {appNav.map((it) => {
            const active = isActive(pathname, it.href);
            return (
              <Link key={it.key} href={it.href} className={cn('relative flex h-14 shrink-0 items-center px-2.5 t-label transition-colors', active ? 'text-text' : 'text-text-muted hover:text-text')} aria-current={active ? 'page' : undefined}>
                {t(it.key)}
                {sectionSoon(it.href) && <SoonTag label={tc('comingSoon')} />}
                {active && <motion.span layoutId="app-nav-underline" transition={spring} className="absolute inset-x-2.5 bottom-0 h-0.5 rounded-full bg-ember" />}
              </Link>
            );
          })}
          <Menu>
            <MenuTrigger className="flex h-14 shrink-0 items-center gap-1 px-2.5 t-label text-text-muted hover:text-text">{t('more')}<ChevronDown className="size-3.5" /></MenuTrigger>
            <MenuContent align="start">
              {appMore.map((m) => {
                const I = moreIcons[m.key];
                return <MenuItem key={m.key} asChild><Link href={m.href}><I />{t(m.key)}</Link></MenuItem>;
              })}
            </MenuContent>
          </Menu>
        </nav>
        <div className="ms-auto flex items-center gap-1.5">
          <button type="button" onClick={() => openModal('search')} className="hidden h-9 items-center gap-2 rounded-md bg-surface-2 px-3 t-label text-text-muted hover:text-text md:inline-flex" aria-label={t('search')} data-testid="search-open">
            <Search className="size-4" /><span className="max-xl:hidden">{t('search')}</span><Kbd>⌘K</Kbd>
          </button>
          <button type="button" onClick={() => openModal('search')} className="grid size-9 place-items-center rounded-md text-text-muted hover:bg-surface-2 md:hidden" aria-label={t('search')}>
            <Search className="size-[18px]" />
          </button>
          {me && me.plan.id !== 'business' && (
            <Button variant="bone" size="sm" className="relative max-sm:hidden" onClick={() => openModal('upgrade')} data-testid="upgrade-btn">
              {t('upgrade')}
              {me.promo ? <Badge variant="promo" className="absolute -end-2 -top-2 rounded-full px-1.5 text-[9px]" data-testid="upgrade-promo">{t('promoOff', { n: me.promo.percentOff })}</Badge> : null}
            </Button>
          )}
          <Link href="/app/assets" className="hidden h-9 items-center gap-1.5 rounded-md px-2.5 t-label text-text-muted hover:bg-surface-2 hover:text-text md:inline-flex">
            <FolderOpen className="size-4" />{t('assets')}
          </Link>
          <CreditBalance compact className="max-xs:hidden" />
          <NotificationsBell />
          <UserMenu />
        </div>
      </div>
      <SideSheet open={open} onOpenChange={setOpen} title={t('main')} side="start">
        <div className="flex items-center justify-between border-b border-line p-4">
          <Wordmark locale={locale} height={22} />
          <button type="button" onClick={() => setOpen(false)} className="grid size-9 place-items-center rounded-md hover:bg-surface-2" aria-label={t('closeMenu')}><X className="size-5" /></button>
        </div>
        <nav className="flex flex-col p-2">
          {appNav.map((it) => (
            <Link key={it.key} href={it.href} className={cn('flex h-11 items-center rounded-md px-3 t-label', isActive(pathname, it.href) ? 'bg-surface-2 text-text' : 'text-text-muted')}>{t(it.key)}{sectionSoon(it.href) && <SoonTag label={tc('comingSoon')} />}</Link>
          ))}
          <div className="my-2 h-px bg-line" />
          {appMore.map((m) => {
            const I = moreIcons[m.key];
            return <Link key={m.key} href={m.href} className={cn('flex h-11 items-center gap-3 rounded-md px-3 t-label', isActive(pathname, m.href) ? 'bg-surface-2 text-text' : 'text-text-muted')}><I className="size-4" />{t(m.key)}</Link>;
          })}
          <div className="my-2 h-px bg-line" />
          <div className="flex items-center justify-between px-3 py-2">
            <CreditBalance />
            <LocaleSwitcher />
          </div>
          {me && <Button variant="bone" className="mx-3 mt-2" onClick={() => { setOpen(false); openModal('upgrade'); }}>{t('upgrade')}</Button>}
        </nav>
      </SideSheet>
    </header>
  );
}

function SoonTag({ label }: { label: string }) {
  return <span className="ms-1.5 rounded-full bg-surface-3 px-1.5 py-px text-[10px] font-medium leading-4 text-text-muted" data-testid="nav-soon">{label}</span>;
}
