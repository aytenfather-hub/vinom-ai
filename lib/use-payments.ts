'use client';
import * as React from 'react';
import { useCatalog } from '@/lib/api/catalog';
import { DemoModeContext } from '@/components/providers/providers';

/**
 * Can people pay yet? Real accounts: only when the `payments.live` switch is on (it is off until live payments
 * are set up — subscribe/top-up answer "coming soon" on the server meanwhile). The local demo keeps its mock checkout.
 */
export function usePaymentsLive(): boolean {
  const demo = React.useContext(DemoModeContext);
  const catalog = useCatalog();
  if (demo) return true;
  return catalog.data?.flags?.['payments.live'] === true;
}
