'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useQueryClient } from '@tanstack/react-query';
import { Gauge, Globe, LifeBuoy, LogOut, Monitor, Moon, Settings, Sun, User, Users, Zap, CreditCard, Shield } from 'lucide-react';
import { Link, useRouter } from '@/i18n/navigation';
import { Menu, MenuContent, MenuItem, MenuLabel, MenuRadioGroup, MenuRadioItem, MenuSeparator, MenuSub, MenuSubContent, MenuSubTrigger, MenuTrigger } from '@/components/ui/menu';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/controls';
import { Credits } from '@/components/ui/spark';
import { useMe } from '@/lib/api/hooks';
import { api } from '@/lib/api/client';
import { useUi } from '@/lib/stores/ui';
import { fmtDate, l10n } from '@/lib/utils';
import { applyTheme, currentThemePref } from './prefs';
import { useSwitchLocale } from './locale-switcher';

import { clearPrivateCaches } from '@/lib/sign-out';
import { usePaymentsLive } from '@/lib/use-payments';
import { useFlags } from '@/lib/api/catalog';
import { boostNotReady } from '@/config/availability';
export function UserMenu() {
  const t = useTranslations('nav');
  const tc = useTranslations('credits');
  const locale = useLocale();
  const { data: me } = useMe();
  const openModal = useUi((s) => s.openModal);
  const canPay = usePaymentsLive();
  const boostOpen = !boostNotReady(useFlags());
  const router = useRouter();
  const qc = useQueryClient();
  const switchLocale = useSwitchLocale();
  const [theme, setTheme] = React.useState<'dark' | 'light' | 'system'>('dark');
  React.useEffect(() => setTheme(currentThemePref()), []);
  if (!me) return null;
  const trial = me.wallet.trialBalance && me.wallet.trialExpiresAt ? { left: me.wallet.trialBalance, expiresAt: me.wallet.trialExpiresAt } : null;
  const monthly = me.plan.monthlyCredits || me.plan.trialCredits || me.plan.dailyFreeCredits || 1;
  const pct = Math.min(100, (me.wallet.balance / Math.max(monthly, me.wallet.balance)) * 100);
  const signOut = async () => {
    await api('/api/auth/logout', { method: 'POST' });
    await clearPrivateCaches(qc);
    router.replace('/');
    router.refresh();
  };
  return (
    <Menu>
      <MenuTrigger className="rounded-full outline-offset-2" aria-label={t('userMenu')} data-testid="user-menu">
        <Avatar seed={me.profile.avatarSeed} name={me.profile.displayName} src={me.profile.avatarUrl} size={34} />
      </MenuTrigger>
      <MenuContent className="w-72">
        <div className="flex items-center gap-3 px-2.5 py-2">
          <Avatar seed={me.profile.avatarSeed} name={me.profile.displayName} src={me.profile.avatarUrl} size={40} />
          <div className="min-w-0">
            <div className="truncate t-label text-text">{me.profile.displayName}</div>
            <div className="flex items-center gap-1.5 t-caption text-text-muted">@{me.profile.username} <Badge variant="pro">{l10n(me.plan.name, locale)}</Badge></div>
          </div>
        </div>
        <div className="mx-2.5 mb-2 rounded-md bg-surface-2 p-2.5">
          <div className="mb-2 flex items-center justify-between">
            <Credits value={me.wallet.balance} className="text-text" sparkClassName="text-ember-ink" />
            <span className="t-caption text-text-muted">{t('left')}</span>
          </div>
          <Progress value={pct} />
          {trial ? (
            <p className="mt-2 t-caption text-text-muted" data-testid="user-menu-trial">
              {tc('trial.short', { date: fmtDate(trial.expiresAt, locale, { day: 'numeric', month: 'long' }) })}
            </p>
          ) : null}
        </div>
        {/* buying (credits, boost, more at once) only while payments are on (`payments.live`) */}
        {canPay ? <>
          <MenuItem onSelect={() => openModal('topup')}><CreditCard />{t('topUp')}</MenuItem>
          {boostOpen ? <MenuItem onSelect={() => openModal('boost')}><Zap />{t('boost')}</MenuItem> : null}
          <MenuItem onSelect={() => openModal('concurrency')}><Gauge />{t('concurrency')}</MenuItem>
        </> : null}
        <MenuSeparator />
        <MenuItem asChild><Link href={`/u/${me.profile.username}`}><User />{t('viewProfile')}</Link></MenuItem>
        <MenuItem asChild><Link href="/app/settings/account"><Settings />{t('manageAccount')}</Link></MenuItem>
        {me.user.role === 'admin' && <MenuItem asChild><Link href="/admin"><Shield />{t('admin')}</Link></MenuItem>}
        <MenuItem asChild><Link href="/creators"><Users />{t('community')}</Link></MenuItem>
        {/* support from inside the studio: the help centre, its AI answers and the contact form are one tap away */}
        <MenuItem asChild><Link href="/help" data-testid="menu-help"><LifeBuoy />{t('helpSupport')}</Link></MenuItem>
        <MenuSeparator />
        <MenuSub>
          <MenuSubTrigger><Globe />{t('language')}<span className="ms-auto t-caption text-text-muted">{locale === 'ar' ? 'العربية' : 'English'}</span></MenuSubTrigger>
          <MenuSubContent>
            <MenuRadioGroup value={locale} onValueChange={switchLocale}>
              <MenuRadioItem value="en">English</MenuRadioItem>
              <MenuRadioItem value="ar">العربية</MenuRadioItem>
            </MenuRadioGroup>
          </MenuSubContent>
        </MenuSub>
        <MenuSub>
          <MenuSubTrigger>{theme === 'light' ? <Sun /> : theme === 'system' ? <Monitor /> : <Moon />}{t('theme')}</MenuSubTrigger>
          <MenuSubContent>
            <MenuRadioGroup value={theme} onValueChange={(v) => { applyTheme(v as typeof theme); setTheme(v as typeof theme); }}>
              <MenuRadioItem value="dark">{t('themeDark')}</MenuRadioItem>
              <MenuRadioItem value="light">{t('themeLight')}</MenuRadioItem>
              <MenuRadioItem value="system">{t('themeSystem')}</MenuRadioItem>
            </MenuRadioGroup>
          </MenuSubContent>
        </MenuSub>
        <MenuSeparator />
        <MenuItem onSelect={signOut} data-testid="sign-out"><LogOut />{t('signOut')}</MenuItem>
      </MenuContent>
    </Menu>
  );
}
