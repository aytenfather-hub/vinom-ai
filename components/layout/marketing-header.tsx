'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { motion } from 'motion/react';
import { Menu as MenuIcon, X } from 'lucide-react';
import { Link, usePathname } from '@/i18n/navigation';
import { Wordmark } from '@/components/brand/logo';
import { Button } from '@/components/ui/button';
import { SideSheet } from '@/components/ui/sheet';
import { marketingNav } from '@/config/nav';
import { useMe } from '@/lib/api/hooks';
import { cn } from '@/lib/utils';
import { spring } from '@/lib/motion';
import { LocaleSwitcher } from './locale-switcher';
import { UserMenu } from './user-menu';

export function MarketingHeader() {
  const t = useTranslations('nav');
  const locale = useLocale();
  const pathname = usePathname();
  const { data: me, isLoading } = useMe();
  const [open, setOpen] = React.useState(false);
  const [scrolled, setScrolled] = React.useState(false);
  React.useEffect(() => setOpen(false), [pathname]);
  React.useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  return (
    <header className={cn('sticky top-0 z-40 transition-colors duration-200', scrolled ? 'border-b border-line bg-ink/85 backdrop-blur-md' : 'border-b border-transparent')}>
      <div className="container-page flex h-16 items-center gap-3">
        <Link href="/" className="flex shrink-0 items-center" aria-label="VINOM AI"><Wordmark locale={locale} height={26} /></Link>
        <nav className="ms-6 hidden items-center lg:flex" aria-label={t('main')}>
          {marketingNav.map((it) => {
            const active = pathname === it.href || pathname.startsWith(it.href + '/');
            return (
              <Link key={it.key} href={it.href} className={cn('relative flex h-16 items-center px-3 t-label transition-colors', active ? 'text-text' : 'text-text-muted hover:text-text')}>
                {t(it.key)}
                {active && <motion.span layoutId="mkt-nav-underline" transition={spring} className="absolute inset-x-3 bottom-3 h-0.5 rounded-full bg-ember" />}
              </Link>
            );
          })}
        </nav>
        <div className="ms-auto flex items-center gap-2">
          <LocaleSwitcher />
          {isLoading ? <span className="h-9 w-24" /> : me ? (
            <>
              <Button asChild variant="bone" size="sm" className="max-sm:hidden"><Link href="/app">{t('openApp')}</Link></Button>
              <UserMenu />
            </>
          ) : (
            <>
              <Button asChild variant="ghost" size="sm" className="max-sm:hidden"><Link href="/login">{t('login')}</Link></Button>
              <Button asChild variant="primary" size="sm"><Link href="/signup">{t('startFree')}</Link></Button>
            </>
          )}
          <button type="button" className="grid size-9 place-items-center rounded-md hover:bg-surface-2 lg:hidden" onClick={() => setOpen(true)} aria-label={t('openMenu')} data-testid="mobile-menu">
            <MenuIcon className="size-5" />
          </button>
        </div>
      </div>
      <SideSheet open={open} onOpenChange={setOpen} title={t('main')}>
        <div className="flex items-center justify-between border-b border-line p-4">
          <Wordmark locale={locale} height={22} />
          <button type="button" onClick={() => setOpen(false)} className="grid size-9 place-items-center rounded-md hover:bg-surface-2" aria-label={t('closeMenu')}><X className="size-5" /></button>
        </div>
        <nav className="flex flex-col p-2">
          {marketingNav.map((it) => <Link key={it.key} href={it.href} className="flex h-12 items-center rounded-md px-3 text-[16px] font-medium text-text hover:bg-surface-2">{t(it.key)}</Link>)}
          <div className="my-3 h-px bg-line" />
          {me ? <Button asChild variant="bone" className="mx-3"><Link href="/app">{t('openApp')}</Link></Button> : (
            <div className="flex flex-col gap-2 px-3">
              <Button asChild variant="primary" size="lg"><Link href="/signup">{t('startFree')}</Link></Button>
              <Button asChild variant="secondary" size="lg"><Link href="/login">{t('login')}</Link></Button>
            </div>
          )}
        </nav>
      </SideSheet>
    </header>
  );
}
