'use client';
import * as React from 'react';
import { useCatalog } from '@/lib/api/catalog';
import { DemoModeContext } from '@/components/providers/providers';

/**
 * Can people pay yet? Real accounts: when the server says checkout is open — the `payments.live` switch is on,
 * or (admins only) the switch is off: test key = test cards, live key = the owner's real test payment. The local demo keeps its mock checkout.
 */
export function usePaymentsLive(serverOpen?: boolean): boolean {
  const demo = React.useContext(DemoModeContext);
  const catalog = useCatalog();
  if (demo) return true;
  // before the catalog arrives (and in the server HTML search engines read), use what the page's server knew
  if (!catalog.data && serverOpen !== undefined) return serverOpen;
  return catalog.data?.payments?.open === true || catalog.data?.flags?.['payments.live'] === true;
}

/** True when checkout runs on Stripe's test mode (admins, switch off): the UI says no real money is taken. */
export function usePaymentsTest(): boolean {
  const catalog = useCatalog();
  return catalog.data?.payments?.test === true;
}

export function useDemoCheckout(): boolean {
  return React.useContext(DemoModeContext);
}
