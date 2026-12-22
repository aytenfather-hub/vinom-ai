'use client';
import * as React from 'react';
import { stableSignedUrls } from '@/lib/api/stable-urls';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'motion/react';
import { Direction } from 'radix-ui';
import { Toaster } from 'sonner';
import { TooltipProvider } from '@/components/ui/menu';
import { GlobalModals } from '@/components/credits/global-modals';
import dynamic from 'next/dynamic';
import { RealtimeBridge } from './realtime-bridge';
import { ScrollMemory } from './scroll-memory';
import { SITE_MEDIA_ORIGIN } from '@/lib/site-media';
import { captureAttribution } from '@/lib/attribution-client';

/** the clip cache follows the site files' host (Supabase, or R2 once NEXT_PUBLIC_SITE_MEDIA_URL points there) */
const SW_URL = SITE_MEDIA_ORIGIN && !SITE_MEDIA_ORIGIN.endsWith('.supabase.co') ? `/sw.js?media=${encodeURIComponent(SITE_MEDIA_ORIGIN)}` : '/sw.js';

// demo-mode only: never in a real site's bundle
const DevUserSwitcher = dynamic(() => import('@/components/layout/dev-user-switcher').then((m) => m.DevUserSwitcher), { ssr: false });

/** html[data-page-hidden] while the tab is in the background: CSS pauses every decorative animation (globals.css). */
/** A public page: same for everyone, safe to reload without losing anything the visitor typed. */
const PUBLIC_PATH = (p: string) => !/^\/(?:(?:ar|en)\/)?(app|admin|onboarding|login|signup|reset-password|forgot-password|verify-email)(\/|$)/.test(p);
const BUILD = process.env.VINOM_COMMIT ?? '';

/**
 * Production only: the service worker that keeps static files, fonts and images on the device (public/sw.js),
 * and keeps every open tab on the newest version:
 *  - sw.js is always checked on the network (updateViaCache none) and again whenever the tab comes back to the front;
 *  - a tab that was in the background for 5+ minutes asks /api/version: if a new version is out, a public page
 *    reloads itself (studio and admin pages never reload on their own: they move to the new version on the next click);
 *  - an app file that failed to load (a busy CDN, a deploy in between) reloads the page once instead of a blank screen.
 */
/** First touch of this tab (UTM tags / referring site), in memory only: sent once with a sign-up (lib/attribution.ts). */
function Attribution() {
  React.useEffect(() => captureAttribution(), []);
  return null;
}

function ServiceWorker() {
  React.useEffect(() => {
    if (process.env.NODE_ENV !== 'production') return;
    try { sessionStorage.removeItem('vinom_busy'); } catch {} // a real page loaded: the busy page's retry count starts over
    let reg: ServiceWorkerRegistration | undefined;
    const go = () => {
      if (!('serviceWorker' in navigator)) return;
      navigator.serviceWorker.register(SW_URL, { scope: '/', updateViaCache: 'none' }).then((r) => { reg = r; }).catch(() => {});
    };
    if (document.readyState === 'complete') go(); else window.addEventListener('load', go, { once: true });

    let hiddenAt = 0;
    const onVisible = () => {
      if (document.hidden) { hiddenAt = Date.now(); return; }
      reg?.update().catch(() => {});
      if (!hiddenAt || Date.now() - hiddenAt < 5 * 60_000 || !BUILD || !PUBLIC_PATH(location.pathname)) return;
      fetch('/api/version', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((v: { commit?: string } | null) => {
        if (v?.commit && v.commit !== 'unknown' && v.commit !== BUILD && !document.querySelector('input:focus, textarea:focus')) location.reload();
      }).catch(() => {});
    };
    document.addEventListener('visibilitychange', onVisible);

    const reloadOnce = () => {
      try {
        const last = Number(sessionStorage.getItem('vinom_chunk_reload') || 0);
        if (Date.now() - last < 60_000) return;
        sessionStorage.setItem('vinom_chunk_reload', String(Date.now()));
      } catch { return; }
      location.reload();
    };
    const onError = (e: Event) => {
      const t = e.target as HTMLScriptElement | HTMLLinkElement | null;
      const src = (t && ('src' in t ? t.src : 'href' in t ? t.href : '')) || '';
      if (src.includes('/_next/static/')) reloadOnce();
    };
    const onRejection = (e: PromiseRejectionEvent) => {
      const m = String((e.reason && (e.reason.name || e.reason.message)) || '');
      if (/ChunkLoadError|Loading chunk|Failed to fetch dynamically imported module|Importing a module script failed/i.test(m)) reloadOnce();
    };
    window.addEventListener('error', onError, true);
    window.addEventListener('unhandledrejection', onRejection);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('error', onError, true);
      window.removeEventListener('unhandledrejection', onRejection);
    };
  }, []);
  return null;
}

function PageVisibility() {
  React.useEffect(() => {
    const root = document.documentElement;
    const sync = () => { if (document.hidden) root.dataset.pageHidden = 'true'; else delete root.dataset.pageHidden; };
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, []);
  return null;
}

export const DemoModeContext = React.createContext(false);

const subscribeNever = () => () => {};
/** the in-app "Reduce motion" preference, set on <html> before the first paint (false on the server) */
const useReducePref = () => React.useSyncExternalStore(subscribeNever, () => document.documentElement.dataset.reduceMotion === 'true', () => false);

export function Providers({ children, locale, demoMode }: { children: React.ReactNode; locale: string; demoMode: boolean }) {
  const reduceMotion = useReducePref();
  const [qc] = React.useState(() => new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: false, retry: 1, staleTime: 10_000, gcTime: 30 * 60_000, structuralSharing: stableSignedUrls } } }));
  const dir = locale === 'ar' ? 'rtl' : 'ltr';
  return (
    <DemoModeContext.Provider value={demoMode}>
      <QueryClientProvider client={qc}>
        <Direction.Provider dir={dir}>
          <MotionConfig reducedMotion={reduceMotion ? 'always' : 'user'}>
            <TooltipProvider delayDuration={250}>
              {children}
              <GlobalModals />
              <PageVisibility />
              <ScrollMemory />
              <ServiceWorker />
        <Attribution />
              {demoMode ? <DevUserSwitcher /> : <RealtimeBridge />}
              <Toaster
                position={dir === 'rtl' ? 'bottom-left' : 'bottom-right'}
                dir={dir}
                toastOptions={{ className: '!bg-surface-3 !text-text !border-line !rounded-md !shadow-pop t-label', duration: 3500 }}
              />
            </TooltipProvider>
          </MotionConfig>
        </Direction.Provider>
      </QueryClientProvider>
    </DemoModeContext.Provider>
  );
}
