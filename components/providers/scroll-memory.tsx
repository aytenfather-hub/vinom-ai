'use client';
import * as React from 'react';
import { usePathname } from 'next/navigation';

/**
 * Back/forward lands where you left the page: the window's scroll position is remembered per URL (memory only)
 * and put back after a back/forward navigation once the page is tall enough again (content from the cache
 * renders a frame or two later). A push navigation (a link) still starts at the top, as before.
 */
const positions = new Map<string, number>();
const here = () => location.pathname + location.search;

export function ScrollMemory() {
  const pathname = usePathname();
  const popped = React.useRef(false);
  React.useEffect(() => {
    let raf = 0;
    // while a navigation swaps pages, the jump to the top must not overwrite the position of the page being left
    let frozenUntil = 0;
    const save = () => { raf = 0; if (performance.now() >= frozenUntil) positions.set(here(), window.scrollY); };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(save); };
    const freeze = () => { frozenUntil = performance.now() + 400; };
    const onPop = () => { popped.current = true; freeze(); };
    const onClick = (e: MouseEvent) => {
      const a = e.target instanceof Element ? e.target.closest('a[href]') : null;
      if (a && (a as HTMLAnchorElement).origin === location.origin) { positions.set(here(), window.scrollY); freeze(); }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('popstate', onPop);
    document.addEventListener('click', onClick, true);
    return () => { window.removeEventListener('scroll', onScroll); window.removeEventListener('popstate', onPop); document.removeEventListener('click', onClick, true); cancelAnimationFrame(raf); };
  }, []);
  React.useEffect(() => {
    if (!popped.current) return;
    popped.current = false;
    const y = positions.get(here());
    if (!y) return;
    // until the page can scroll that far (≤ 1.5 s); a person scrolling meanwhile wins
    let raf = 0;
    let stop = false;
    const quit = () => { stop = true; };
    const start = performance.now();
    const tick = () => {
      if (stop) return;
      if (document.documentElement.scrollHeight - window.innerHeight >= y - 2) { window.scrollTo(0, y); return; }
      if (performance.now() - start < 1500) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    window.addEventListener('wheel', quit, { passive: true, once: true });
    window.addEventListener('touchstart', quit, { passive: true, once: true });
    return () => { cancelAnimationFrame(raf); window.removeEventListener('wheel', quit); window.removeEventListener('touchstart', quit); };
  }, [pathname]);
  return null;
}

/** sign-out: forget scroll positions too (nothing of the last user's pages is kept) */
export function clearScrollMemory() {
  positions.clear();
}
