'use client';
import * as React from 'react';
import { stableSignedUrls } from '@/lib/api/stable-urls';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'motion/react';
import { Direction } from 'radix-ui';
import { Toaster } from 'sonner';
import { TooltipProvider } from '@/components/ui/menu';
import { GlobalModals } from '@/components/credits/global-modals';
import { DevUserSwitcher } from '@/components/layout/dev-user-switcher';
import { RealtimeBridge } from './realtime-bridge';

export const DemoModeContext = React.createContext(false);

export function Providers({ children, locale, reduceMotion, demoMode }: { children: React.ReactNode; locale: string; reduceMotion: boolean; demoMode: boolean }) {
  const [qc] = React.useState(() => new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: false, retry: 1, staleTime: 10_000, structuralSharing: stableSignedUrls } } }));
  const dir = locale === 'ar' ? 'rtl' : 'ltr';
  return (
    <DemoModeContext.Provider value={demoMode}>
      <QueryClientProvider client={qc}>
        <Direction.Provider dir={dir}>
          <MotionConfig reducedMotion={reduceMotion ? 'always' : 'user'}>
            <TooltipProvider delayDuration={250}>
              {children}
              <GlobalModals />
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
