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

// demo-mode only: never in a real site's bundle
const DevUserSwitcher = dynamic(() => import('@/components/layout/dev-user-switcher').then((m) => m.DevUserSwitcher), { ssr: false });

/** html[data-page-hidden] while the tab is in the background: CSS pauses every decorative animation (globals.css). */
/** Production only: the service worker that keeps static files, fonts and images on the device (public/sw.js). */
function ServiceWorker() {
  React.useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    const go = () => { navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {}); };
    if (document.readyState === 'complete') go(); else window.addEventListener('load', go, { once: true });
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

export function Providers({ children, locale, reduceMotion, demoMode }: { children: React.ReactNode; locale: string; reduceMotion: boolean; demoMode: boolean }) {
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
