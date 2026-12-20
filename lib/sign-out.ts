'use client';
import type { QueryClient } from '@tanstack/react-query';
import { clearSessionState } from '@/lib/use-session-state';
import { clearScrollMemory } from '@/components/providers/scroll-memory';

const EPOCH_KEY = 'vinom.auth-epoch';
/** Changes on every sign-out on this device (any tab); a page restored from the back/forward cache compares it. */
export function authEpoch(): string {
  try { return localStorage.getItem(EPOCH_KEY) ?? ''; } catch { return ''; }
}

/**
 * Everything of the signed-out user that this tab keeps is dropped, so the next person on this device sees none
 * of it: the data cache (lists, balance, profile), remembered tabs/filters and scroll positions, and the service
 * worker's copies of private media (signed files of the user's own results). Public site media stays cached.
 */
export async function clearPrivateCaches(qc?: QueryClient) {
  try { localStorage.setItem(EPOCH_KEY, String(Date.now())); } catch { /* private mode */ }
  qc?.cancelQueries();
  qc?.clear();
  clearSessionState();
  clearScrollMemory();
  try {
    if ('caches' in window) await caches.delete('vinom-private-v1');
    navigator.serviceWorker?.controller?.postMessage({ type: 'signed-out' });
  } catch { /* no cache storage: nothing kept */ }
}
