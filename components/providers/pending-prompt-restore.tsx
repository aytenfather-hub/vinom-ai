'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import { usePathname, useRouter } from '@/i18n/navigation';
import { clearPending, peekPending, studioHref } from '@/lib/pending-prompt';

/**
 * Brings a new account back to the idea it typed on the home page (lib/pending-prompt.ts): from the app home
 * (where signup / onboarding ends) straight into the studio with the text; elsewhere a notice with "Open it".
 * Used once: cleared as soon as it is sent to the studio or shown as the notice (the notice never repeats).
 */
export function PendingPromptRestore() {
  const t = useTranslations('app.pending');
  const pathname = usePathname();
  const sp = useSearchParams();
  const router = useRouter();
  const shown = React.useRef(false);
  React.useEffect(() => {
    const p = peekPending();
    if (!p) return;
    if (pathname === `/app/${p.kind}` && (sp.get('prompt') ?? '').trim() === p.prompt.trim()) { clearPending(); return; }
    // the link carries the text, so the idea is delivered: cleared now (it used to stay and come back on every page)
    if (pathname === '/app' || pathname === `/app/${p.kind}`) { clearPending(); router.replace(studioHref(p)); return; }
    if (shown.current) return;
    shown.current = true;
    // shown once: whether the customer opens it, closes it or lets it fade, it does not come back on the next page
    clearPending();
    toast(t('title'), {
      description: p.prompt.length > 90 ? `${p.prompt.slice(0, 90)}…` : p.prompt,
      duration: 12_000,
      action: { label: t('open'), onClick: () => router.push(studioHref(p)) },
    });
  }, [pathname, sp, router, t]);
  return null;
}
