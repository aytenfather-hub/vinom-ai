'use client';
import * as React from 'react';
import { createNavigation } from 'next-intl/navigation';
import { routing } from './routing';
import { netInfo, posterOnly } from '@/lib/showcase';

const nav = createNavigation(routing);
type Props = React.ComponentProps<typeof nav.Link>;
const warmed = new Map<string, number>();

/**
 * The site's link (keeps the language prefix). Pages are fetched ahead only on intent — pointer over the link, keyboard
 * focus, or a finger down — at most once per 30 s per link and never on data saver. Links are not prefetched just for
 * being on screen: a page shows dozens of them, and fetching them all at load was a burst of requests per visit.
 * Pass `prefetch` explicitly to get Next's own behaviour back for one link.
 */
export const Link = React.forwardRef<HTMLAnchorElement, Props>(function Link({ prefetch, onPointerEnter, onFocus, onTouchStart, ...props }, ref) {
  const router = nav.useRouter();
  const warm = () => {
    if (prefetch !== undefined) return;
    const key = JSON.stringify([props.href, props.locale ?? null]);
    const now = Date.now();
    if ((warmed.get(key) ?? 0) > now - 30_000 || posterOnly(netInfo())) return;
    warmed.set(key, now);
    try {
      router.prefetch(props.href as Parameters<typeof router.prefetch>[0], props.locale ? { locale: props.locale } : undefined);
    } catch {
      // an href the router cannot prefetch (external, hash only): the click still navigates normally
    }
  };
  return (
    <nav.Link
      ref={ref}
      prefetch={prefetch ?? false}
      onPointerEnter={(e) => { onPointerEnter?.(e); warm(); }}
      onFocus={(e) => { onFocus?.(e); warm(); }}
      onTouchStart={(e) => { onTouchStart?.(e); warm(); }}
      {...props}
    />
  );
});
