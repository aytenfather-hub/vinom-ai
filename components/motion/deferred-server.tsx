'use client';
import * as React from 'react';
import { onIdle } from './gsap';

/**
 * Off-screen parts of a page, rendered on the server but not part of the first HTML: one request (a server action)
 * fetches every slot of the group, at the first scroll/tap/key, when a slot comes into view, or when the
 * browser goes idle a few seconds after the start.
 * A slot keeps its reserved height until then; on failure the slot simply stays empty (the page around it works).
 */
type Nodes = Record<string, React.ReactNode>;
const Ctx = React.createContext<{ nodes: Nodes | null; request: () => void }>({ nodes: null, request: () => {} });

export function DeferredGroup({ load, idleTimeout = 4000, startDelay = 6000, children }: { load: () => Promise<Nodes>; idleTimeout?: number; startDelay?: number; children: React.ReactNode }) {
  const [nodes, setNodes] = React.useState<Nodes | null>(null);
  const started = React.useRef(false);
  const request = React.useCallback(() => {
    if (started.current) return;
    started.current = true;
    load().then((n) => React.startTransition(() => setNodes(n)), () => { started.current = false; });
  }, [load]);
  // no work on hidden parts while the page is starting up on a phone: the first scroll, tap or key (the carousel's
  // own scroll too: capture sees it), a slot coming near, or a quiet moment after the start loads the group
  React.useEffect(() => {
    const evs = ['scroll', 'pointerdown', 'touchstart', 'keydown', 'wheel'] as const;
    const go = () => request();
    evs.forEach((e) => window.addEventListener(e, go, { capture: true, passive: true, once: true }));
    let cancelIdle = () => {};
    const t = window.setTimeout(() => { cancelIdle = onIdle(request, idleTimeout); }, startDelay);
    return () => { evs.forEach((e) => window.removeEventListener(e, go, { capture: true })); window.clearTimeout(t); cancelIdle(); };
  }, [request, idleTimeout, startDelay]);
  const value = React.useMemo(() => ({ nodes, request }), [nodes, request]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function DeferredSlot({ name, className }: { name: string; className?: string }) {
  const { nodes, request } = React.useContext(Ctx);
  const ref = React.useRef<HTMLDivElement>(null);
  const node = nodes?.[name];
  React.useEffect(() => {
    if (nodes || !ref.current) return;
    if (typeof IntersectionObserver === 'undefined') { request(); return; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) request(); }, { rootMargin: '300px 200px' });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [nodes, request]);
  if (node !== undefined) return <>{node}</>;
  return <div ref={ref} aria-hidden className={className} />;
}
