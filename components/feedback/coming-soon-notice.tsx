'use client';
import * as React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { Sparkles } from 'lucide-react';
import { ApiClientError } from '@/lib/api/client';
import { usePathname } from '@/i18n/navigation';
import { editToolSoon, sectionSoon } from '@/config/availability';

/**
 * A calm "coming soon" line under the app header, shown only while a query that the current page is using has been
 * answered `coming_soon` by the server (a part of the site that is not live yet). It needs no per-page wiring and
 * disappears by itself as soon as that part goes live. Sections listed in config/availability.ts show it on every page. Nothing on the page moves: it is a slim bar above the content.
 */
export function ComingSoonNotice() {
  const t = useTranslations('common');
  const qc = useQueryClient();
  const cache = qc.getQueryCache();
  const check = React.useCallback(
    () => cache.findAll({ type: 'active' }).some((q) => q.state.status === 'error' && q.state.error instanceof ApiClientError && q.state.error.code === 'coming_soon'),
    [cache],
  );
  const [soon, setSoon] = React.useState(false);
  React.useEffect(() => {
    setSoon(check());
    // the cache notifies while other components render (a query observer is made): update after that render,
    // not inside it (React: "Cannot update a component while rendering a different component")
    let live = true;
    const off = cache.subscribe(() => queueMicrotask(() => { if (live) setSoon(check()); }));
    return () => { live = false; off(); };
  }, [cache, check]);
  const pathname = usePathname();
  const editSlug = pathname.match(/^\/app\/edit\/([a-z-]+)/)?.[1];
  if (!soon && !sectionSoon(pathname) && !(editSlug && editToolSoon(editSlug))) return null;
  return (
    <div role="status" data-testid="coming-soon-notice" className="flex items-center justify-center gap-2 border-b border-line bg-surface-2/80 px-3 py-2 text-center t-caption text-text-muted backdrop-blur">
      <Sparkles className="size-3.5 shrink-0 text-ember" aria-hidden />
      <span><span className="font-semibold text-text">{t('comingSoon')}</span> · {t('comingSoonNotice')}</span>
    </div>
  );
}
