'use client';
import { useLocale } from 'next-intl';
import { useSwitchLocale } from './locale-switcher';
import { Segmented } from '@/components/ui/controls';

export function FooterLocale() {
  const locale = useLocale();
  const switchTo = useSwitchLocale();
  return <Segmented value={locale} onChange={switchTo} options={[{ value: 'en', label: 'English' }, { value: 'ar', label: 'العربية' }]} size="sm" ariaLabel="Language" className="w-fit" />;
}
