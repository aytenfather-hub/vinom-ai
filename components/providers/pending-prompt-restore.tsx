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
 * Once the studio shows the text, the saved idea is cleared (used once).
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
    if (pathname === '/app' || pathname === `/app/${p.kind}`) { router.replace(studioHref(p)); return; }
    if (shown.current) return;
    shown.current = true;
    toast(t('title'), {
      description: p.prompt.length > 90 ? `${p.prompt.slice(0, 90)}…` : p.prompt,
      duration: 12_000,
      action: { label: t('open'), onClick: () => router.push(studioHref(p)) },
      onDismiss: () => clearPending(),
    });
  }, [pathname, sp, router, t]);
  return null;
}
