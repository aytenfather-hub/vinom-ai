'use client';
import * as React from 'react';
import { usePathname } from 'next/navigation';

/**
 * useState that survives leaving the page and coming back in the same tab (tabs, filters, grid/list, zoom):
 * kept per page in memory only, so a full reload starts clean (no hydration mismatch) and nothing is written to
 * disk. Holds UI choices only, never user data; cleared on sign-out (clearSessionState).
 */
const mem = new Map<string, unknown>();

export function clearSessionState() {
  mem.clear();
}

export function useSessionState<T>(name: string, initial: T | (() => T)): [T, React.Dispatch<React.SetStateAction<T>>] {
  const path = usePathname();
  const key = `${path}|${name}`;
  const [value, setValue] = React.useState<T>(() => (mem.has(key) ? (mem.get(key) as T) : typeof initial === 'function' ? (initial as () => T)() : initial));
  React.useEffect(() => { mem.set(key, value); }, [key, value]);
  return [value, setValue];
}
