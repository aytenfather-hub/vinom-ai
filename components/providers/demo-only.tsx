'use client';
import * as React from 'react';
import { DemoModeContext } from './providers';

/** True only on a demo-data build (local dev, the old preview). Real sites (staging with keys, vinomai.com) get false. */
export const useIsDemo = () => React.useContext(DemoModeContext);

/** Renders its children only on a demo-data build: notes such as "mock payment" must never reach a real site. */
export function DemoOnly({ children }: { children: React.ReactNode }) {
  return useIsDemo() ? <>{children}</> : null;
}
