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
import { appMore, appNav as allAppNav } from '@/config/nav';
import { hiddenSection, sectionSoon } from '@/config/availability';
import { useUi } from '@/lib/stores/ui';
import { useMe } from '@/lib/api/hooks';
import { cn } from '@/lib/utils';
import { spring } from '@/lib/motion';
import { CreditBalance } from '@/components/credits/credit-balance';
import { UserMenu } from './user-menu';
import { NotificationsBell } from './notifications-bell';
import { LocaleSwitcher } from './locale-switcher';
import { useIntentPrefetch } from '@/lib/use-intent-prefetch';
import { usePaymentsLive } from '@/lib/use-payments';

const moreIcons = { agent: Bot, projects: Layers, history: Clock, assets: FolderOpen, notifications: Bell, settings: Settings } as const;

/** The main menu for this viewer: staff-only studios are left out for customers on the real site. */
function useAppNav() {
  const { data: me } = useMe();
  const isAdmin = me?.user.role === 'admin';
  return React.useMemo(() => allAppNav.filter((it) => !hiddenSection(it.href, isAdmin)), [isAdmin]);
}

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
  const canPay = usePaymentsLive();
  const { data: me } = useMe();
  const appNav = useAppNav();
  const [open, setOpen] = React.useState(false);
  const intent = useIntentPrefetch();
  React.useEffect(() => setOpen(false), [pathname]);
  // the phone menu was opened: its first studios are the likely next page — warm them (limited to three)
  React.useEffect(() => {
    if (open) appNav.filter((it) => !isActive(pathname, it.href)).slice(0, 3).forEach((it) => intent.warm(it.href));
  }, [open, pathname, intent]);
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
        <AppNavBar pathname={pathname} />
        <div className="ms-auto flex items-center gap-1.5">
          <button type="button" onClick={() => openModal('search')} className="hidden h-9 items-center gap-2 rounded-md bg-surface-2 px-3 t-label text-text-muted hover:text-text md:inline-flex" aria-label={t('search')} data-testid="search-open">
            <Search className="size-4" /><span className="max-xl:hidden">{t('search')}</span><Kbd>⌘K</Kbd>
          </button>
          <button type="button" onClick={() => openModal('search')} className="grid size-9 place-items-center rounded-md text-text-muted hover:bg-surface-2 md:hidden" aria-label={t('search')}>
            <Search className="size-[18px]" />
          </button>
          {me && me.plan.id !== 'business' && canPay && (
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
            <Link key={it.key} href={it.href} prefetch={false} {...intent(it.href)} className={cn('flex h-11 items-center rounded-md px-3 t-label', isActive(pathname, it.href) ? 'bg-surface-2 text-text' : 'text-text-muted')}>{t(it.key)}{sectionSoon(it.href) && <SoonTag label={tc('comingSoon')} />}</Link>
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
          {me && canPay && <Button variant="bone" className="mx-3 mt-2" onClick={() => { setOpen(false); openModal('upgrade'); }}>{t('upgrade')}</Button>}
        </nav>
      </SideSheet>
    </header>
  );
}

/**
 * Top bar links. Every link that does not fit moves into «More» (links tagged «soon» go first), and «More» itself sits
 * outside the links so it can never scroll away or slide under the search button. Order and targets stay the same.
 */
function AppNavBar({ pathname }: { pathname: string }) {
  const t = useTranslations('nav');
  const tc = useTranslations('common');
  const intent = useIntentPrefetch();
  const appNav = useAppNav();
  const wrap = React.useRef<HTMLDivElement>(null);
  const measure = React.useRef<HTMLDivElement>(null);
  const moreRef = React.useRef<HTMLButtonElement>(null);
  const [hidden, setHidden] = React.useState<Set<string>>(() => new Set());

  const fit = React.useCallback(() => {
    const box = wrap.current;
    const m = measure.current;
    if (!box || !m) return;
    const widths = new Map<string, number>();
    m.querySelectorAll<HTMLElement>('[data-key]').forEach((el) => widths.set(el.dataset.key!, el.getBoundingClientRect().width));
    const room = box.getBoundingClientRect().width - (moreRef.current?.getBoundingClientRect().width ?? 90) - 4;
    // drop order: «soon» links first (from the end), then the rest from the end
    const order = [...appNav.filter((it) => sectionSoon(it.href)).reverse(), ...appNav.filter((it) => !sectionSoon(it.href)).reverse()];
    let total = appNav.reduce((a, it) => a + (widths.get(it.key) ?? 0), 0);
    const out = new Set<string>();
    for (const it of order) {
      if (total <= room) break;
      // never hide the page the user is on
      if (isActive(pathname, it.href)) continue;
      out.add(it.key);
      total -= widths.get(it.key) ?? 0;
    }
    setHidden((prev) => (prev.size === out.size && [...out].every((k) => prev.has(k)) ? prev : out));
  }, [pathname, appNav]);

  React.useLayoutEffect(() => {
    fit();
    const ro = new ResizeObserver(fit);
    if (wrap.current) ro.observe(wrap.current);
    document.fonts?.ready.then(fit).catch(() => undefined);
    return () => ro.disconnect();
  }, [fit]);

  const shown = appNav.filter((it) => !hidden.has(it.key));
  const overflow = appNav.filter((it) => hidden.has(it.key));
  const linkCls = 'relative flex h-14 shrink-0 items-center px-2.5 t-label transition-colors';
  return (
    <div ref={wrap} className="relative ms-2 hidden min-w-0 flex-1 items-center lg:flex">
      {/* invisible copy, only to measure each link at its real width */}
      <div ref={measure} aria-hidden className="pointer-events-none invisible absolute start-0 top-0 flex whitespace-nowrap">
        {appNav.map((it) => <span key={it.key} data-key={it.key} className={linkCls}>{t(it.key)}{sectionSoon(it.href) && <SoonDot label={tc('comingSoon')} />}</span>)}
      </div>
      <nav className="flex min-w-0 items-center overflow-hidden" aria-label={t('main')} data-testid="app-nav">
        {shown.map((it) => {
          const active = isActive(pathname, it.href);
          return (
            <Link key={it.key} href={it.href} prefetch={false} {...intent(it.href)} className={cn(linkCls, active ? 'text-text' : 'text-text-muted hover:text-text')} aria-current={active ? 'page' : undefined}>
              {t(it.key)}
              {sectionSoon(it.href) && <SoonDot label={tc('comingSoon')} />}
              {active && <motion.span layoutId="app-nav-underline" transition={spring} className="absolute inset-x-2.5 bottom-0 h-0.5 rounded-full bg-ember" />}
            </Link>
          );
        })}
      </nav>
      <Menu>
        <MenuTrigger ref={moreRef} className="flex h-14 shrink-0 items-center gap-1 px-2.5 t-label text-text-muted hover:text-text" data-testid="nav-more">{t('more')}<ChevronDown className="size-3.5" /></MenuTrigger>
        <MenuContent align="start">
          {overflow.map((it) => (
            <MenuItem key={it.key} asChild>
              <Link href={it.href} data-testid={`nav-more-${it.key}`}>{t(it.key)}{sectionSoon(it.href) && <span className="ms-auto text-[11px] text-text-muted">{tc('comingSoon')}</span>}</Link>
            </MenuItem>
          ))}
          {overflow.length ? <div role="separator" className="my-1 h-px bg-line" /> : null}
          {appMore.map((m) => {
            const I = moreIcons[m.key];
            return <MenuItem key={m.key} asChild><Link href={m.href}><I />{t(m.key)}</Link></MenuItem>;
          })}
        </MenuContent>
      </Menu>
    </div>
  );
}

/** «Soon» in the top bar: a small dot (the word is read by screen readers and shown on hover). */
function SoonDot({ label }: { label: string }) {
  return <span className="ms-1.5 inline-block size-1.5 shrink-0 rounded-full bg-text-muted/70" title={label} data-testid="nav-soon"><span className="sr-only">{label}</span></span>;
}

function SoonTag({ label }: { label: string }) {
  return <span className="ms-1.5 rounded-full bg-surface-3 px-1.5 py-px text-[10px] font-medium leading-4 text-text-muted" data-testid="nav-soon">{label}</span>;
}
