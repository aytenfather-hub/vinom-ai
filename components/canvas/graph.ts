import type { Edge, Node } from '@xyflow/react';
import type { GenerationStatus, MediaKind } from '@/lib/types';

/** Canvas graph model + pure helpers (type-checked connections, topological order, request building). */

export type NodeKind = 'prompt' | 'image' | 'video' | 'upscale';
export type PortKind = 'text' | MediaKind;
export type RunStatus = 'idle' | GenerationStatus | 'skipped';

export interface CanvasNodeData extends Record<string, unknown> {
  kind: NodeKind;
  text?: string;
  model?: string;
  aspectRatio?: string;
  duration?: number;
  scale?: 2 | 4;
  status?: RunStatus;
  progress?: number;
  generationId?: string;
  output?: { kind: MediaKind; url: string; thumbUrl?: string; durationSec?: number };
  cost?: number;
  refunded?: boolean;
}
export type CanvasNode = Node<CanvasNodeData, 'vinom'>;
export type CanvasEdge = Edge;

export const DEFAULTS: Record<NodeKind, Partial<CanvasNodeData>> = {
  prompt: { text: '' },
  image: { model: 'flux-schnell', aspectRatio: '16:9' },
  video: { model: 'seedance-1-lite', duration: 5, aspectRatio: '16:9' },
  upscale: { scale: 2 },
};

const incoming = (id: string, edges: CanvasEdge[]) => edges.filter((e) => e.target === id);
const byId = (nodes: CanvasNode[]) => new Map(nodes.map((n) => [n.id, n]));

/** What a node outputs. Upscale passes through the kind of its input (unknown until connected). */
export function outputKind(n: CanvasNode, nodes: CanvasNode[], edges: CanvasEdge[], seen = new Set<string>()): PortKind | null {
  if (n.data.kind === 'prompt') return 'text';
  if (n.data.kind === 'image') return 'image';
  if (n.data.kind === 'video') return 'video';
  if (seen.has(n.id)) return null;
  seen.add(n.id);
  const src = incoming(n.id, edges)[0];
  const up = src ? byId(nodes).get(src.source) : undefined;
  return up ? outputKind(up, nodes, edges, seen) : null;
}

/** Can `source` feed `target`? Enforces port types, one input per type, and no cycles. */
export function canConnect(sourceId: string, targetId: string, nodes: CanvasNode[], edges: CanvasEdge[]): boolean {
  if (sourceId === targetId) return false;
  const map = byId(nodes);
  const s = map.get(sourceId), t = map.get(targetId);
  if (!s || !t) return false;
  const kind = outputKind(s, nodes, edges);
  if (!kind) return false;
  const ins = incoming(targetId, edges).filter((e) => e.source !== sourceId).map((e) => map.get(e.source)).filter(Boolean) as CanvasNode[];
  const inKinds = ins.map((n) => outputKind(n, nodes, edges));
  if (edges.some((e) => e.source === sourceId && e.target === targetId)) return false;
  if (createsCycle(sourceId, targetId, edges)) return false;
  switch (t.data.kind) {
    case 'prompt': return false;
    case 'image': return kind === 'text' && !inKinds.includes('text');
    case 'video': return (kind === 'text' || kind === 'image') && !inKinds.includes(kind);
    case 'upscale': return (kind === 'image' || kind === 'video') && ins.length === 0;
  }
}

export function createsCycle(sourceId: string, targetId: string, edges: CanvasEdge[]) {
  const stack = [targetId];
  const seen = new Set<string>();
  while (stack.length) {
    const cur = stack.pop()!;
    if (cur === sourceId) return true;
    if (seen.has(cur)) continue;
    seen.add(cur);
    for (const e of edges) if (e.source === cur) stack.push(e.target);
  }
  return false;
}

/** Kahn topological order of all nodes (cycles are prevented on connect). */
export function topoOrder(nodes: CanvasNode[], edges: CanvasEdge[]): CanvasNode[] {
  const indeg = new Map(nodes.map((n) => [n.id, 0]));
  for (const e of edges) if (indeg.has(e.target) && indeg.has(e.source)) indeg.set(e.target, (indeg.get(e.target) ?? 0) + 1);
  const map = byId(nodes);
  const q = nodes.filter((n) => indeg.get(n.id) === 0).sort((a, b) => a.position.x - b.position.x || a.position.y - b.position.y);
  const out: CanvasNode[] = [];
  while (q.length) {
    const n = q.shift()!;
    out.push(n);
    for (const e of edges.filter((x) => x.source === n.id)) {
      const d = (indeg.get(e.target) ?? 0) - 1;
      indeg.set(e.target, d);
      if (d === 0 && map.get(e.target)) q.push(map.get(e.target)!);
    }
  }
  return out;
}

export function downstream(id: string, edges: CanvasEdge[]): Set<string> {
  const out = new Set<string>();
  const stack = [id];
  while (stack.length) {
    const cur = stack.pop()!;
    for (const e of edges) if (e.source === cur && !out.has(e.target)) { out.add(e.target); stack.push(e.target); }
  }
  return out;
}

/** The prompt that reaches a node: its own text input, or the prompt of the node feeding it. */
export function effectivePrompt(id: string, nodes: CanvasNode[], edges: CanvasEdge[], seen = new Set<string>()): string {
  if (seen.has(id)) return '';
  seen.add(id);
  const map = byId(nodes);
  const n = map.get(id);
  if (!n) return '';
  if (n.data.kind === 'prompt') return (n.data.text ?? '').trim();
  const ins = incoming(id, edges).map((e) => map.get(e.source)).filter(Boolean) as CanvasNode[];
  const text = ins.find((x) => x.data.kind === 'prompt');
  if (text) return (text.data.text ?? '').trim();
  for (const x of ins) {
    const p = effectivePrompt(x.id, nodes, edges, seen);
    if (p) return p;
  }
  return '';
}

export type Issue = 'needsPrompt' | 'needsInput' | 'emptyPrompt';

/** Validation for running a node: returns an issue key or null. */
export function nodeIssue(n: CanvasNode, nodes: CanvasNode[], edges: CanvasEdge[]): Issue | null {
  const map = byId(nodes);
  const ins = incoming(n.id, edges).map((e) => map.get(e.source)).filter(Boolean) as CanvasNode[];
  switch (n.data.kind) {
    case 'prompt': return (n.data.text ?? '').trim().length < 3 && edges.some((e) => e.source === n.id) ? 'emptyPrompt' : null;
    case 'image': return ins.some((x) => x.data.kind === 'prompt') ? ((effectivePrompt(n.id, nodes, edges).length < 3) ? 'emptyPrompt' : null) : 'needsPrompt';
    case 'video': return ins.length === 0 ? 'needsInput' : effectivePrompt(n.id, nodes, edges).length < 3 && !ins.some((x) => outputKind(x, nodes, edges) === 'image') ? 'emptyPrompt' : null;
    case 'upscale': return ins.length === 0 ? 'needsInput' : null;
  }
}

export interface RequestPlan { tool: string; params: Record<string, unknown> }

/** Tool + params for the server quote (and generation). Upscale depends on the upstream media kind. */
export function requestFor(n: CanvasNode, nodes: CanvasNode[], edges: CanvasEdge[]): RequestPlan | null {
  const d = n.data;
  if (d.kind === 'image') return { tool: 'image.create', params: { model: d.model, aspectRatio: d.aspectRatio ?? '16:9', resolution: '1K', numImages: 1 } };
  if (d.kind === 'video') return { tool: 'video.create', params: { model: d.model, duration: d.duration ?? 5, resolution: '720p', aspectRatio: d.aspectRatio ?? '16:9', sound: false } };
  if (d.kind === 'upscale') {
    const src = incoming(n.id, edges)[0];
    const up = src ? nodes.find((x) => x.id === src.source) : undefined;
    const kind = up ? outputKind(up, nodes, edges) : null;
    const ratio = up?.data.aspectRatio ?? upstreamRatio(up, nodes, edges);
    if (kind === 'image') return { tool: 'edit.image', params: { tool: 'upscale-image', scale: d.scale ?? 2, aspectRatio: ratio } };
    if (kind === 'video') return { tool: 'edit.video', params: { tool: 'upscale-video', duration: Math.max(1, Math.round(up?.data.output?.durationSec ?? up?.data.duration ?? 5)), targetResolution: '1080p', aspectRatio: ratio } };
  }
  return null;
}

function upstreamRatio(n: CanvasNode | undefined, nodes: CanvasNode[], edges: CanvasEdge[]): string {
  if (!n) return '16:9';
  if (n.data.aspectRatio) return n.data.aspectRatio;
  const src = incoming(n.id, edges)[0];
  return upstreamRatio(src ? nodes.find((x) => x.id === src.source) : undefined, nodes, edges);
}

export function inputsFor(n: CanvasNode, nodes: CanvasNode[], edges: CanvasEdge[]) {
  const map = byId(nodes);
  return incoming(n.id, edges)
    .map((e) => map.get(e.source))
    .filter((x): x is CanvasNode => !!x && !!x.data.output)
    .map((x) => ({ kind: x.data.output!.kind, url: x.data.output!.url, label: x.data.kind }));
}

// ---------------------------------------------------------------- starter graph
export function starterGraph(): { nodes: CanvasNode[]; edges: CanvasEdge[] } {
  const mk = (id: string, kind: NodeKind, x: number, y: number, extra: Partial<CanvasNodeData> = {}): CanvasNode => ({ id, type: 'vinom', position: { x, y }, data: { kind, ...DEFAULTS[kind], ...extra, status: 'idle' } });
  return {
    nodes: [
      mk('n1', 'prompt', 0, 60, { text: 'A lone astronaut walking through a desert of glowing sand dunes at dusk, cinematic' }),
      mk('n2', 'image', 340, 0),
      mk('n3', 'video', 680, 40),
      mk('n4', 'upscale', 1020, 80),
    ],
    edges: [
      { id: 'e1-2', source: 'n1', target: 'n2' },
      { id: 'e2-3', source: 'n2', target: 'n3' },
      { id: 'e3-4', source: 'n3', target: 'n4' },
    ],
  };
}
