'use client';
import { pathPrefix } from '@/i18n/routing';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { Brain, Bell, ChevronLeft, ChevronRight, CreditCard, Gift, Globe, KeyRound, Lock, Palette, Shield, SlidersHorizontal, UserCog, UserRound, Users } from 'lucide-react';
import { Link, usePathname } from '@/i18n/navigation';
import { demoOnlySettings, settingsNav, type SettingsSection } from '@/config/nav';
import { useIsDemo } from '@/components/providers/demo-only';
import { Spark } from '@/components/ui/spark';
import { Badge } from '@/components/ui/badge';
import { useMe } from '@/lib/api/hooks';
import { useFeature } from '@/lib/api/catalog';
import { cn } from '@/lib/utils';

export const sectionIcons: Record<SettingsSection, React.ComponentType<{ className?: string }>> = {
  profile: UserRound,
  account: UserCog,
  security: Shield,
  billing: CreditCard,
  credits: ({ className }) => <Spark className={className} />,
  defaults: SlidersHorizontal,
  notifications: Bell,
  language: Globe,
  appearance: Palette,
  'api-keys': KeyRound,
  referrals: Gift,
  privacy: Lock,
  team: Users,
  brain: Brain,
};

const sectionFromPath = (p: string) => {
  const m = p.match(/^\/app\/settings\/?([^/]*)/);
  const s = m?.[1] ?? '';
  return (settingsNav as readonly string[]).includes(s) ? (s as SettingsSection) : null;
};

/** Settings shell: sidebar on desktop; on mobile the index list (/app/settings) → section page with a back link. */
export function SettingsShell({ children }: { children: React.ReactNode }) {
  const t = useTranslations('settings');
  const pathname = usePathname();
  const active = sectionFromPath(pathname);
  return (
    <div className="container-page py-6 md:py-10">
      <div className="md:grid md:grid-cols-[232px_minmax(0,1fr)] md:gap-10 lg:grid-cols-[256px_minmax(0,1fr)]">
        <aside className="max-md:hidden">
          <div className="sticky top-24">
            <p className="mb-4 t-display-m">{t('title')}</p>
            <SettingsNavList active={active} variant="sidebar" />
          </div>
        </aside>
        <div className="min-w-0">
          {active ? (
            <Link href="/app/settings" className="mb-4 inline-flex h-10 items-center gap-1 rounded-md pe-3 t-label text-text-muted hover:text-text md:hidden" data-testid="settings-back">
              <ChevronLeft className="size-4 rtl:-scale-x-100" />
              {t('title')}
            </Link>
          ) : null}
          {children}
        </div>
      </div>
    </div>
  );
}

export function SettingsNavList({ active, variant }: { active: SettingsSection | null; variant: 'sidebar' | 'index' }) {
  const t = useTranslations('settings');
  const { data: me } = useMe();
  const isDemo = useIsDemo();
  const groups: SettingsSection[][] = [
    ['profile', 'account', 'security'],
    ['billing', 'credits', 'team', 'referrals'],
    ['defaults', 'notifications', 'language', 'appearance'],
    ['api-keys', 'privacy'],
  ];
  const ordered = groups.flat();
  // «المخ» shows only while one of its flags is on (new section, added at the end)
  const kitOn = useFeature('brain.brand_kit');
  const prefsOn = useFeature('brain.preferences');
  const brainOn = kitOn || prefsOn;
  const rest = settingsNav.filter((s) => !ordered.includes(s) && (s !== 'brain' || brainOn));
  if (rest.length) groups.push([...rest]);
  const visibleGroups = isDemo ? groups : groups.map((g) => g.filter((s) => !demoOnlySettings.includes(s))).filter((g) => g.length);
  return (
    <nav aria-label={t('title')} className={cn('flex flex-col', variant === 'sidebar' ? 'gap-4' : 'gap-5')}>
      {visibleGroups.map((g, gi) => (
        <ul key={gi} className={cn('flex flex-col', variant === 'index' && 'overflow-hidden rounded-lg border border-line bg-surface-1')}>
          {g.map((s) => {
            const Icon = sectionIcons[s];
            const on = s === active;
            const badge = s === 'team' && me && me.plan.id !== 'business' ? <Badge variant="pro">Business</Badge> : null;
            return (
              <li key={s} className={cn(variant === 'index' && 'border-t border-line first:border-t-0')}>
                <Link
                  href={`/app/settings/${s}`}
                  aria-current={on ? 'page' : undefined}
                  data-testid={`settings-nav-${s}`}
                  className={cn(
                    'relative flex items-center gap-3 t-label transition-colors',
                    variant === 'sidebar' ? 'h-10 rounded-md px-3' : 'h-14 px-4',
                    on ? 'bg-surface-2 text-text' : 'text-text-muted hover:bg-surface-2 hover:text-text',
                    variant === 'index' && 'text-text',
                  )}
                >
                  {on && variant === 'sidebar' ? <span className="absolute inset-y-2 start-0 w-0.5 rounded-full bg-ember" aria-hidden /> : null}
                  <Icon className="size-4 shrink-0" />
                  <span className="min-w-0 flex-1 truncate">{t(`nav.${s}`)}</span>
                  {badge}
                  {variant === 'index' ? <ChevronRight className="size-4 text-text-muted rtl:-scale-x-100" /> : null}
                </Link>
              </li>
            );
          })}
        </ul>
      ))}
    </nav>
  );
}

/** Mobile index (/app/settings). On wide screens it forwards to the first section. */
export function SettingsIndex() {
  const t = useTranslations('settings');
  const { data: me } = useMe();
  React.useEffect(() => {
    if (window.matchMedia('(min-width: 768px)').matches) window.location.replace(`${pathPrefix(document.documentElement.lang)}/app/settings/profile`);
  }, []);
  return (
    <div>
      <h1 className="mb-1 t-display-m">{t('title')}</h1>
      {me ? <p className="mb-5 t-body text-text-muted">{me.user.email}</p> : <div className="mb-5 h-5" />}
      <SettingsNavList active={null} variant="index" />
    </div>
  );
}
