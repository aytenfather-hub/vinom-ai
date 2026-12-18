'use client';
import * as React from 'react';
import { Background, Controls, MiniMap, Panel, ReactFlow, ReactFlowProvider, useEdgesState, useNodesState, useReactFlow, type Connection, type Edge } from '@xyflow/react';
import '@xyflow/react/style.css';
import { useQueries, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { FolderOpen, LayoutList, Loader2, MoreHorizontal, Network, Play, Plus, RotateCcw, Save, Square, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Credits } from '@/components/ui/spark';
import { Segmented } from '@/components/ui/controls';
import { Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuTrigger } from '@/components/ui/menu';
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Field, Input } from '@/components/ui/input';
import { api, ApiClientError } from '@/lib/api/client';
import { qk, useMe } from '@/lib/api/hooks';
import { useUi } from '@/lib/stores/ui';
import type { Generation } from '@/lib/types';
import type { Quote } from '@/config/pricing';
import { cn, fmtRelative } from '@/lib/utils';
import {
  DEFAULTS, canConnect, downstream, effectivePrompt, inputsFor, nodeIssue, outputKind, requestFor, starterGraph, topoOrder,
  type CanvasEdge, type CanvasNode, type CanvasNodeData, type Issue, type NodeKind,
} from './graph';
import { CanvasContext, FlowNode, KIND_ICON, NodeSettings, NodeStatus, summary } from './flow-node';
import { MediaTile } from '@/components/media/media-tile';

const nodeTypes = { vinom: FlowNode };
const CUR_KEY = 'vinom.canvas.v1.current';
const SAVED_KEY = 'vinom.canvas.v1.saved';
type Saved = { id: string; name: string; savedAt: string; nodes: CanvasNode[]; edges: CanvasEdge[] };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function useIsMobile() {
  const [m, setM] = React.useState(false);
  React.useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const on = () => setM(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return m;
}

/** Strip transient run state before storing (keep finished outputs). */
const persistable = (nodes: CanvasNode[]) =>
  nodes.map((n) => ({ ...n, selected: false, data: { ...n.data, status: n.data.output ? n.data.status : 'idle', progress: n.data.output ? 100 : 0 } as CanvasNodeData }));

function readSaved(): Saved[] {
  try { return JSON.parse(localStorage.getItem(SAVED_KEY) ?? '[]') as Saved[]; } catch { return []; }
}

export function CanvasEditor() {
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);
  if (!mounted) return <div className="h-[calc(100dvh-3.5rem)] animate-pulse bg-surface-1" aria-busy />;
  return (
    <ReactFlowProvider>
      <Editor />
    </ReactFlowProvider>
  );
}

function Editor() {
  const t = useTranslations('canvas');
  const locale = useLocale();
  const qc = useQueryClient();
  const openModal = useUi((s) => s.openModal);
  const { data: me } = useMe();
  const isMobile = useIsMobile();
  const rf = useReactFlow<CanvasNode, CanvasEdge>();

  const initial = React.useMemo(() => {
    try {
      const raw = localStorage.getItem(CUR_KEY);
      if (raw) return JSON.parse(raw) as { nodes: CanvasNode[]; edges: CanvasEdge[] };
    } catch { /* corrupted → starter */ }
    return starterGraph();
  }, []);
  const [nodes, setNodes, onNodesChange] = useNodesState<CanvasNode>(initial.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState<CanvasEdge>(initial.edges);
  const [view, setView] = React.useState<'canvas' | 'list'>('canvas');
  const [running, setRunning] = React.useState(false);
  const [issues, setIssues] = React.useState<Record<string, Issue | undefined>>({});
  const [saveOpen, setSaveOpen] = React.useState(false);
  const [saveName, setSaveName] = React.useState('');
  const [saved, setSaved] = React.useState<Saved[]>([]);
  const stopRef = React.useRef(false);
  const nodesRef = React.useRef(nodes);
  nodesRef.current = nodes;
  const edgesRef = React.useRef(edges);
  edgesRef.current = edges;

  React.useEffect(() => setSaved(readSaved()), []);
  // autosave current graph
  React.useEffect(() => {
    const id = setTimeout(() => {
      try { localStorage.setItem(CUR_KEY, JSON.stringify({ nodes: persistable(nodes), edges })); } catch { /* quota */ }
    }, 400);
    return () => clearTimeout(id);
  }, [nodes, edges]);

  const update = React.useCallback((id: string, patch: Partial<CanvasNodeData>) => {
    setNodes((ns) => ns.map((n) => (n.id === id ? { ...n, data: { ...n.data, ...patch } } : n)));
    setIssues((m) => (m[id] ? { ...m, [id]: undefined } : m));
  }, [setNodes]);
  const remove = React.useCallback((id: string) => {
    setNodes((ns) => ns.filter((n) => n.id !== id));
    setEdges((es) => es.filter((e) => e.source !== id && e.target !== id));
  }, [setNodes, setEdges]);

  // ---------------------------------------------------------------- server quotes (sum = estimate)
  const plans = nodes.map((n) => { const req = requestFor(n, nodes, edges); return { id: n.id, req, key: req ? JSON.stringify(req) : null }; });
  const uniq = [...new Set(plans.map((p) => p.key).filter((k): k is string => !!k))];
  const quoteResults = useQueries({
    queries: uniq.map((k) => {
      const req = JSON.parse(k) as { tool: string; params: Record<string, unknown> };
      return { queryKey: ['quote', req.tool, req.params], queryFn: () => api<Quote>('/api/credits/quote', { body: req }), staleTime: 60_000, retry: false };
    }),
  });
  const quotes: Record<string, number | null | undefined> = {};
  plans.forEach((p) => {
    const r = p.key ? quoteResults[uniq.indexOf(p.key)] : undefined;
    quotes[p.id] = r ? r.data?.total ?? (r.isError ? null : undefined) : undefined;
  });
  const runnable = nodes.filter((n) => n.data.kind !== 'prompt');
  const quoting = quoteResults.some((q) => q.isFetching);
  const total = runnable.reduce((a, n) => a + (quotes[n.id] ?? 0), 0);
  const kinds: Record<string, string | null> = {};
  for (const n of nodes) {
    const src = edges.find((e) => e.target === n.id);
    const up = src ? nodes.find((x) => x.id === src.source) : undefined;
    kinds[n.id] = up ? outputKind(up, nodes, edges) : null;
  }

  // ---------------------------------------------------------------- editing
  const isValidConnection = React.useCallback((c: Connection | Edge) => canConnect(c.source, c.target, nodesRef.current, edgesRef.current), []);
  const onConnect = React.useCallback((c: Connection) => {
    if (!canConnect(c.source, c.target, nodesRef.current, edgesRef.current)) { toast.error(t('invalidEdge')); return; }
    setEdges((es) => [...es, { id: `e-${c.source}-${c.target}`, source: c.source, target: c.target }]);
  }, [setEdges, t]);

  const addNode = (kind: NodeKind) => {
    const id = `n${Date.now().toString(36)}`;
    const el = document.querySelector('[data-testid=canvas-flow]')?.getBoundingClientRect();
    const center = el ? rf.screenToFlowPosition({ x: el.left + el.width / 2, y: el.top + el.height / 2 }) : { x: 0, y: 0 };
    const jitter = (nodes.length % 5) * 24;
    setNodes((ns) => [...ns, { id, type: 'vinom', position: { x: center.x - 128 + jitter, y: center.y - 80 + jitter }, data: { kind, ...DEFAULTS[kind], status: 'idle' } }]);
  };

  const loadGraph = (g: { nodes: CanvasNode[]; edges: CanvasEdge[] }) => {
    setNodes(g.nodes);
    setEdges(g.edges);
    setIssues({});
    setTimeout(() => rf.fitView({ padding: 0.2, duration: 300 }), 50);
  };

  const doSave = () => {
    const name = saveName.trim() || t('untitled');
    const entry: Saved = { id: `cv_${Date.now().toString(36)}`, name, savedAt: new Date().toISOString(), nodes: persistable(nodes), edges };
    const next = [entry, ...readSaved().filter((s) => s.name !== name)].slice(0, 12);
    try {
      localStorage.setItem(SAVED_KEY, JSON.stringify(next));
      setSaved(next);
      toast.success(t('saved', { name }));
      setSaveOpen(false);
    } catch { toast.error(t('saveError')); }
  };
  const deleteSaved = (id: string) => {
    const next = readSaved().filter((s) => s.id !== id);
    localStorage.setItem(SAVED_KEY, JSON.stringify(next));
    setSaved(next);
  };

  // ---------------------------------------------------------------- run chain
  const run = async () => {
    const order = topoOrder(nodesRef.current, edgesRef.current);
    const found: Record<string, Issue> = {};
    for (const n of order) { const i = nodeIssue(n, nodesRef.current, edgesRef.current); if (i) found[n.id] = i; }
    setIssues(found);
    if (Object.keys(found).length) { toast.error(t('fixIssues')); return; }
    const steps = order.filter((n) => n.data.kind !== 'prompt');
    if (!steps.length) { toast.error(t('nothingToRun')); return; }
    if (me && me.wallet.balance < total) { openModal('topup', { needed: total, balance: me.wallet.balance }); return; }

    setRunning(true);
    stopRef.current = false;
    const local: Record<string, Partial<CanvasNodeData>> = {};
    const patch = (id: string, p: Partial<CanvasNodeData>) => { local[id] = { ...local[id], ...p }; update(id, p); };
    const current = () => nodesRef.current.map((n) => (local[n.id] ? { ...n, data: { ...n.data, ...local[n.id] } } : n));
    for (const n of steps) patch(n.id, { status: 'queued', progress: 0, output: undefined, generationId: undefined, refunded: false });
    const blocked = new Set<string>();
    let ok = 0, failed = 0;
    try {
      for (const step of steps) {
        if (stopRef.current) { patch(step.id, { status: 'idle' }); continue; }
        if (blocked.has(step.id)) { patch(step.id, { status: 'skipped' }); continue; }
        const ns = current();
        const node = ns.find((x) => x.id === step.id);
        if (!node) continue;
        const req = requestFor(node, ns, edgesRef.current);
        if (!req) { patch(step.id, { status: 'skipped' }); continue; }
        const body = { tool: req.tool, prompt: node.data.kind === 'upscale' ? '' : effectivePrompt(node.id, ns, edgesRef.current), params: req.params, inputs: inputsFor(node, ns, edgesRef.current) };

        let gen: Generation | null = null;
        for (let attempt = 0; attempt < 120 && !gen; attempt++) {
          try {
            gen = await api<{ generation: Generation }>('/api/generations', { body }).then((r) => r.generation);
          } catch (e) {
            if (e instanceof ApiClientError && e.code === 'concurrency_limit') { await sleep(1500); continue; }
            if (e instanceof ApiClientError && e.code === 'insufficient_credits') { openModal('topup', { needed: e.data?.needed, balance: e.data?.balance }); stopRef.current = true; }
            else toast.error(e instanceof ApiClientError && e.code === 'prompt_blocked' ? t('blocked') : t('runError'));
            break;
          }
        }
        if (!gen) { patch(step.id, { status: stopRef.current ? 'idle' : 'failed' }); downstream(step.id, edgesRef.current).forEach((d) => blocked.add(d)); if (!stopRef.current) failed++; continue; }
        qc.invalidateQueries({ queryKey: qk.me });
        patch(step.id, { generationId: gen.id, status: gen.status, progress: gen.progress, cost: gen.cost });
        let g: Generation = gen;
        while (g.status === 'queued' || g.status === 'running') {
          await sleep(1000);
          try { g = await api<{ generation: Generation }>(`/api/generations/${g.id}`).then((r) => r.generation); } catch { /* transient */ }
          patch(step.id, { status: g.status, progress: g.progress });
        }
        if (g.status === 'succeeded' && g.outputs[0]) {
          const o = g.outputs[0];
          patch(step.id, { status: 'succeeded', progress: 100, output: { kind: o.kind, url: o.url, thumbUrl: o.thumbUrl, durationSec: o.durationSec } });
          ok++;
        } else {
          patch(step.id, { status: g.status === 'canceled' ? 'canceled' : 'failed', refunded: Boolean(g.refunded), cost: g.cost });
          downstream(step.id, edgesRef.current).forEach((d) => blocked.add(d));
          failed++;
        }
      }
    } finally {
      setRunning(false);
      qc.invalidateQueries({ queryKey: qk.me });
      qc.invalidateQueries({ queryKey: ['generations'] });
      qc.invalidateQueries({ queryKey: ['ledger'] });
    }
    if (failed) toast.warning(t('runPartial', { ok, failed }));
    else if (ok) toast.success(t('runDone', { n: ok }));
  };

  const ctx = React.useMemo(() => ({ update, remove, quotes, issues, kinds, readOnly: isMobile, running }), [update, remove, quotes, issues, kinds, isMobile, running]);
  const balanceShort = !!me && me.wallet.balance < total;

  return (
    <CanvasContext.Provider value={ctx}>
      <div className="flex h-[calc(100dvh-3.5rem)] min-h-0 flex-col" data-testid="canvas-editor">
        <div className="flex min-h-14 shrink-0 flex-wrap items-center gap-2 border-b border-line px-3 py-2 md:px-4">
          <h1 className="me-1 inline-flex items-center gap-2 t-label text-text"><Network className="size-4 text-text-muted" />{t('title')}</h1>
          <Segmented<'canvas' | 'list'>
            size="sm"
            ariaLabel={t('view.label')}
            value={view}
            onChange={setView}
            options={[{ value: 'canvas', label: <><Network className="size-3.5" />{t('view.canvas')}</> }, { value: 'list', label: <><LayoutList className="size-3.5" />{t('view.list')}</> }]}
          />
          <div className="ms-auto flex items-center gap-2">
            <span className="hidden flex-col items-end leading-tight sm:flex" data-testid="canvas-estimate" data-total={total}>
              <span className="t-caption text-text-muted">{t('estimate')}</span>
              <span className="inline-flex items-center gap-1">{quoting ? <Loader2 className="size-3 animate-spin text-text-muted motion-reduce:animate-none" /> : null}<Credits value={total} className="text-ember-ink" /></span>
            </span>
            <Menu>
              <MenuTrigger asChild>
                <Button variant="outline" size="icon" aria-label={t('menu.more')} data-testid="canvas-menu" disabled={running}><MoreHorizontal /></Button>
              </MenuTrigger>
              <MenuContent className="w-64">
                <MenuItem onSelect={() => { setSaveName(''); setSaveOpen(true); }} data-testid="canvas-save"><Save />{t('menu.save')}</MenuItem>
                <MenuItem onSelect={() => loadGraph(starterGraph())}><RotateCcw />{t('menu.starter')}</MenuItem>
                <MenuItem onSelect={() => loadGraph({ nodes: [], edges: [] })}><Trash2 />{t('menu.clear')}</MenuItem>
                <MenuSeparator />
                <MenuLabel>{t('menu.saved')}</MenuLabel>
                {saved.length === 0 ? <div className="px-2.5 pb-2 t-caption text-text-muted">{t('menu.noSaved')}</div> : null}
                {saved.map((s) => (
                  <MenuItem key={s.id} onSelect={() => { loadGraph({ nodes: s.nodes, edges: s.edges }); toast.success(t('loaded', { name: s.name })); }} className="justify-between" data-testid="canvas-load-item">
                    <span className="inline-flex min-w-0 items-center gap-2.5"><FolderOpen /><span className="truncate">{s.name}</span></span>
                    <span className="flex items-center gap-1">
                      <span className="t-caption text-text-muted">{fmtRelative(s.savedAt, locale)}</span>
                      <span
                        role="button"
                        tabIndex={-1}
                        aria-label={t('menu.deleteSaved')}
                        onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); deleteSaved(s.id); }}
                        className="grid size-6 place-items-center rounded-sm hover:bg-surface-3"
                      ><Trash2 className="!size-3.5" /></span>
                    </span>
                  </MenuItem>
                ))}
              </MenuContent>
            </Menu>
            {running ? (
              <Button variant="secondary" onClick={() => { stopRef.current = true; toast.info(t('stopping')); }} data-testid="canvas-stop"><Square />{t('stop')}</Button>
            ) : (
              <Button
                variant="primary"
                onClick={balanceShort ? () => openModal('topup', { needed: total, balance: me?.wallet.balance }) : run}
                disabled={!runnable.length || quoting}
                data-testid="canvas-run"
                data-cost={total}
              >
                <Play className="fill-current" />{balanceShort ? t('getCredits') : t('run')}<Credits value={total} />
              </Button>
            )}
          </div>
        </div>

        {view === 'canvas' ? (
          <div className="relative min-h-0 flex-1" dir="ltr" data-testid="canvas-flow" style={{
            ['--xy-edge-stroke' as string]: 'var(--text-muted)', ['--xy-edge-stroke-selected' as string]: 'var(--text)', ['--xy-connectionline-stroke' as string]: 'var(--text)',
            ['--xy-background-color' as string]: 'var(--ink)', ['--xy-controls-button-background-color' as string]: 'var(--surface-2)', ['--xy-controls-button-background-color-hover' as string]: 'var(--surface-3)',
            ['--xy-controls-button-color' as string]: 'var(--text)', ['--xy-controls-button-border-color' as string]: 'var(--line)', ['--xy-minimap-background-color' as string]: 'var(--surface-1)',
            ['--xy-minimap-mask-background-color' as string]: 'color-mix(in oklab, var(--ink) 60%, transparent)', ['--xy-minimap-node-background-color' as string]: 'var(--surface-3)',
            ['--xy-attribution-background-color' as string]: 'transparent', ['--xy-edge-stroke-width' as string]: '1.5',
          }}>
            <ReactFlow<CanvasNode, CanvasEdge>
              ariaLabelConfig={{
                'node.a11yDescription.default': t('a11y.node'),
                'node.a11yDescription.keyboardDisabled': t('a11y.nodeNoKeys'),
                'node.a11yDescription.ariaLiveMessage': ({ direction, x, y }: { direction: string; x: number; y: number }) => t('a11y.moved', { direction, x: Math.round(x), y: Math.round(y) }),
                'edge.a11yDescription.default': t('a11y.edge'),
                'controls.ariaLabel': t('a11y.controls'),
                'controls.zoomIn.ariaLabel': t('a11y.zoomIn'),
                'controls.zoomOut.ariaLabel': t('a11y.zoomOut'),
                'controls.fitView.ariaLabel': t('a11y.fitView'),
                'controls.interactive.ariaLabel': t('a11y.interactive'),
                'minimap.ariaLabel': t('a11y.minimap'),
                'handle.ariaLabel': t('a11y.handle'),
              }}
              nodes={nodes}
              edges={edges}
              nodeTypes={nodeTypes}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onConnect={onConnect}
              isValidConnection={isValidConnection}
              nodesDraggable={!isMobile && !running}
              nodesConnectable={!isMobile && !running}
              edgesFocusable={!isMobile}
              deleteKeyCode={running || isMobile ? null : ['Backspace', 'Delete']}
              fitView
              fitViewOptions={{ padding: 0.2 }}
              minZoom={0.2}
              maxZoom={1.6}
              attributionPosition="top-right"
              forceColorMode="dark"
              aria-label={t('title')}
            >
              <Background gap={22} size={1.2} color="var(--line)" />
              <Controls showInteractive={false} position="bottom-left" />
              {!isMobile ? <MiniMap pannable zoomable position="bottom-right" className="!rounded-md !border !border-line" /> : null}
              {!isMobile ? (
                <Panel position="top-center">
                  <div className="flex items-center gap-1 rounded-md border border-line bg-surface-1 p-1 shadow-pop" role="toolbar" aria-label={t('palette')} data-testid="canvas-palette" dir={locale === 'ar' ? 'rtl' : 'ltr'}>
                    <span className="px-2 t-caption text-text-muted">{t('palette')}</span>
                    {(['prompt', 'image', 'video', 'upscale'] as const).map((k) => {
                      const Icon = KIND_ICON[k];
                      return (
                        <button key={k} type="button" onClick={() => addNode(k)} disabled={running} className="flex h-10 items-center gap-2 rounded-sm px-2.5 t-label text-text hover:bg-surface-2 disabled:opacity-40" data-testid={`palette-${k}`}>
                          <Plus className="size-3.5 text-text-muted" /><Icon className="size-4" />{t(`nodes.${k}`)}
                        </button>
                      );
                    })}
                  </div>
                </Panel>
              ) : (
                <Panel position="top-left">
                  <span className="rounded-sm bg-surface-1 px-2 py-1 t-caption text-text-muted" dir={locale === 'ar' ? 'rtl' : 'ltr'}>{t('mobileReadOnly')}</span>
                </Panel>
              )}
            </ReactFlow>
          </div>
        ) : (
          <NodeList nodes={nodes} edges={edges} quotes={quotes} issues={issues} kinds={kinds} />
        )}
      </div>

      <Dialog open={saveOpen} onOpenChange={setSaveOpen}>
        <DialogContent size="sm">
          <DialogHeader><DialogTitle>{t('menu.save')}</DialogTitle></DialogHeader>
          <DialogBody>
            <Field label={t('saveName')} htmlFor="canvas-name">
              <Input id="canvas-name" value={saveName} onChange={(e) => setSaveName(e.target.value)} maxLength={60} placeholder={t('untitled')} onKeyDown={(e) => e.key === 'Enter' && doSave()} data-testid="canvas-save-name" autoFocus />
            </Field>
          </DialogBody>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setSaveOpen(false)}>{t('cancel')}</Button>
            <Button variant="secondary" onClick={doSave} data-testid="canvas-save-confirm"><Save />{t('menu.saveShort')}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </CanvasContext.Provider>
  );
}

/** Mobile-friendly fallback: nodes in run order with status, settings, prompt and outputs. */
function NodeList({ nodes, edges, quotes, issues, kinds }: { nodes: CanvasNode[]; edges: CanvasEdge[]; quotes: Record<string, number | null | undefined>; issues: Record<string, Issue | undefined>; kinds: Record<string, string | null> }) {
  const t = useTranslations('canvas');
  const ctx = React.useContext(CanvasContext)!;
  const order = topoOrder(nodes, edges);
  if (!order.length) return <div className="grid flex-1 place-items-center p-6 t-body text-text-muted">{t('emptyList')}</div>;
  return (
    <ol className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-3 overflow-y-auto p-3 md:p-6" data-testid="canvas-list">
      {order.map((n, i) => {
        const Icon = KIND_ICON[n.data.kind];
        const from = edges.filter((e) => e.target === n.id).map((e) => order.findIndex((x) => x.id === e.source) + 1).filter((x) => x > 0);
        return (
          <li key={n.id} className={cn('flex flex-col gap-2 rounded-md border bg-surface-1 p-3', issues[n.id] ? 'border-danger' : 'border-line')} data-testid={`list-node-${n.data.kind}`}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="grid size-7 place-items-center rounded-sm bg-surface-3 font-mono text-[12px]">{i + 1}</span>
              <Icon className="size-4 text-text-muted" />
              <span className="t-label text-text">{t(`nodes.${n.data.kind}`)}</span>
              <NodeStatus d={n.data} />
              {from.length ? <span className="t-caption text-text-muted">{t('fromStep', { n: from.join(', ') })}</span> : null}
              {n.data.kind !== 'prompt' ? <span className="ms-auto">{quotes[n.id] != null ? <Credits value={quotes[n.id]!} className="text-ember-ink" /> : '—'}</span> : null}
            </div>
            {n.data.kind === 'prompt' ? (
              <textarea value={n.data.text ?? ''} onChange={(e) => ctx.update(n.id, { text: e.target.value })} readOnly={ctx.running} rows={3} aria-label={t('nodes.prompt')} className="w-full resize-none rounded-sm border border-line bg-surface-2 p-2 t-body text-text outline-none focus:border-ultra" />
            ) : (
              <>
                <span className="t-caption text-text-muted" dir="ltr">{summary(n.data, kinds[n.id], t)}</span>
                {!ctx.running ? <NodeSettings id={n.id} d={n.data} kindIn={kinds[n.id]} /> : null}
                {n.data.output ? <MediaTile kind={n.data.output.kind} src={n.data.output.url} poster={n.data.output.thumbUrl} className="aspect-video" /> : null}
              </>
            )}
            {issues[n.id] ? <span className="t-caption text-danger">{t(`issues.${issues[n.id]}`)}</span> : null}
          </li>
        );
      })}
    </ol>
  );
}
