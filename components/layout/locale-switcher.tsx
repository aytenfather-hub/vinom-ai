'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { ChevronDown, Globe } from 'lucide-react';
import { usePathname, useRouter } from '@/i18n/navigation';
import { Menu, MenuContent, MenuRadioGroup, MenuRadioItem, MenuTrigger } from '@/components/ui/menu';
import { cn } from '@/lib/utils';

export function useSwitchLocale() {
  const router = useRouter();
  const pathname = usePathname();
  // the query is read at click time (not with useSearchParams), so public pages that show this switcher stay static
  return (locale: string) => {
    const q = window.location.search.slice(1);
    router.replace(`${pathname}${q ? `?${q}` : ''}`, { locale });
  };
}

/** "EN ▾" switcher used in headers. */
export function LocaleSwitcher({ className }: { className?: string }) {
  const locale = useLocale();
  const t = useTranslations('common');
  const switchTo = useSwitchLocale();
  return (
    <Menu>
      <MenuTrigger className={cn('inline-flex h-9 items-center gap-1 rounded-md px-2 t-label text-text-muted hover:bg-surface-2 hover:text-text', className)} aria-label={t('language')}>
        <Globe className="size-4 sm:hidden" />
        <span className="max-sm:hidden">{locale.toUpperCase()}</span>
        <ChevronDown className="size-3.5 max-sm:hidden" />
      </MenuTrigger>
      <MenuContent>
        <MenuRadioGroup value={locale} onValueChange={switchTo}>
          <MenuRadioItem value="en">English</MenuRadioItem>
          <MenuRadioItem value="ar">العربية</MenuRadioItem>
        </MenuRadioGroup>
      </MenuContent>
    </Menu>
  );
}
