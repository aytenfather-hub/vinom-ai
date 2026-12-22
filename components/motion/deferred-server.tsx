'use client';
import * as React from 'react';
import { onIdle } from './gsap';

/**
 * Off-screen parts of a page, rendered on the server but not part of the first HTML: one request (a server action)
 * fetches every slot of the group, when the first slot comes within ~1.5 screens or the browser goes idle.
 * A slot keeps its reserved height until then; on failure the slot simply stays empty (the page around it works).
 */
type Nodes = Record<string, React.ReactNode>;
const Ctx = React.createContext<{ nodes: Nodes | null; request: () => void }>({ nodes: null, request: () => {} });

export function DeferredGroup({ load, idleTimeout = 4000, children }: { load: () => Promise<Nodes>; idleTimeout?: number; children: React.ReactNode }) {
  const [nodes, setNodes] = React.useState<Nodes | null>(null);
  const started = React.useRef(false);
  const request = React.useCallback(() => {
    if (started.current) return;
    started.current = true;
    load().then((n) => React.startTransition(() => setNodes(n)), () => { started.current = false; });
  }, [load]);
  React.useEffect(() => onIdle(request, idleTimeout), [request, idleTimeout]);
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
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) request(); }, { rootMargin: '1200px 1200px' });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [nodes, request]);
  if (node !== undefined) return <>{node}</>;
  return <div ref={ref} aria-hidden className={className} />;
}
