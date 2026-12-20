'use client';
import { cn } from '@/lib/utils';
import { openCookieSettings } from './consent-store';

/** Footer «Cookie settings»: reopens the consent manager, so withdrawing is as easy as agreeing. */
export function CookieSettingsLink({ label, className }: { label: string; className?: string }) {
  return (
    <button type="button" onClick={openCookieSettings} data-testid="cookie-settings-link" className={cn('text-start hover:text-text', className)}>
      {label}
    </button>
  );
}
