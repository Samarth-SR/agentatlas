import { useEffect, useMemo, useRef } from 'react';
import cytoscape from 'cytoscape';
import type { Flow, OrgGraph } from '@agentatlas/core/src/types';

export interface PathState {
  path: string[];
  tone: 'select' | 'attack' | 'safe';
  /** number of path nodes lit so far (animation progress) */
  progress: number;
  deniedId?: string;
}

const C = { ink: '#1C1C1C', paper: '#F1F1EF', g400: '#A3A39E', g600: '#5C5C57', g700: '#3D3D3B', line: '#D3D2CC', red: '#E5484D', redDeep: '#C7363B', sage: '#5F7A5E', sageLight: '#8FA68E' };
const COL: Record<string, number> = { agent: 0, mcp_server: 1, tool: 2, data_store: 3, credential: 3, external_sink: 4 };
const MONO = 'JetBrains Mono, ui-monospace, monospace';

const STYLE: cytoscape.StylesheetJson = [
  { selector: 'node', style: { label: 'data(dlabel)', 'font-family': MONO, 'font-size': 'data(fs)', color: C.ink, 'text-valign': 'bottom', 'text-margin-y': 6, 'text-wrap': 'wrap', 'text-max-width': '140px', 'text-background-color': '#fff', 'text-background-opacity': 0.85, 'text-background-padding': '2px', 'background-color': '#fff', 'border-width': 1, 'border-color': C.g400, width: 28, height: 28, 'transition-property': 'background-color, border-color, opacity', 'transition-duration': 150 } },
  { selector: 'node[?top]', style: { 'text-valign': 'top', 'text-margin-y': -6 } },
  { selector: 'node[kind="agent"]', style: { shape: 'round-rectangle', 'background-color': C.ink, color: '#fff', 'text-valign': 'center', 'text-margin-y': 0, 'text-background-opacity': 0, 'text-wrap': 'none', width: 'data(w)', height: 30, 'border-color': C.ink } },
  { selector: 'node[kind="mcp_server"]', style: { shape: 'rectangle', 'border-color': C.ink, 'text-valign': 'center', 'text-margin-y': 0, 'text-background-opacity': 0, 'text-wrap': 'none', width: 'data(w)', height: 30 } },
  { selector: 'node[kind="tool"]', style: { shape: 'ellipse', width: 28, height: 28 } },
  { selector: 'node[kind="data_store"]', style: { shape: 'barrel', width: 36, height: 32 } },
  { selector: 'node[kind="credential"]', style: { shape: 'diamond', width: 36, height: 36 } },
  { selector: 'node[kind="external_sink"]', style: { shape: 'hexagon', width: 38, height: 34, 'border-color': C.redDeep } },
  { selector: 'node[ring="untrusted"]', style: { 'border-width': 3, 'border-style': 'dashed', 'border-color': C.ink } },
  { selector: 'node[ring="sensitive"]', style: { 'border-width': 3, 'border-color': C.g700 } },
  { selector: 'node[ring="sink"]', style: { 'border-width': 3, 'border-color': C.redDeep } },
  { selector: 'node[?inferred]', style: { 'border-style': 'dotted' } },
  { selector: 'edge', style: { width: 1.5, 'line-color': C.g400, 'target-arrow-color': C.g400, 'target-arrow-shape': 'triangle', 'arrow-scale': 0.9, 'curve-style': 'bezier', label: 'data(elabel)', 'font-family': MONO, 'font-size': 12, color: C.redDeep, 'text-background-color': C.paper, 'text-background-opacity': 1, 'text-background-padding': '2px' } },
  { selector: '.faded', style: { opacity: 0.35 } },
  { selector: 'node.sel', style: { 'border-color': C.ink, 'border-width': 3, 'z-index': 10 } },
  { selector: 'edge.sel', style: { 'line-color': C.ink, 'target-arrow-color': C.ink, width: 2.5, 'z-index': 10 } },
  { selector: 'node.hot', style: { 'background-color': C.red, 'border-color': C.redDeep, 'border-width': 3, 'border-style': 'solid', opacity: 1, 'z-index': 10 } },
  { selector: 'edge.hot', style: { 'line-color': C.red, 'target-arrow-color': C.red, width: 3, opacity: 1, 'z-index': 10 } },
  { selector: 'node.safe', style: { 'background-color': C.sageLight, 'border-color': C.sage, 'border-width': 3, 'border-style': 'solid', opacity: 1, 'z-index': 10 } },
  { selector: 'edge.safe', style: { 'line-color': C.sage, 'target-arrow-color': C.sage, width: 3, opacity: 1, 'z-index': 10 } },
  { selector: 'node.head', style: { 'overlay-color': C.red, 'overlay-opacity': 0.25, 'overlay-padding': 9 } },
  { selector: 'node.safe.head', style: { 'overlay-color': C.sage } },
  { selector: 'node.denied', style: { 'background-color': '#fff', 'border-color': C.redDeep, 'border-width': 4, 'font-weight': 'bold', color: C.redDeep, opacity: 1, 'z-index': 11 } },
  { selector: 'edge.denied', style: { 'line-color': C.redDeep, 'target-arrow-color': C.redDeep, 'line-style': 'dashed', width: 3, opacity: 1, 'z-index': 11, 'font-weight': 'bold' } },
  { selector: '.dim', style: { opacity: 0.2, 'background-color': C.g400, 'line-color': C.line, 'target-arrow-color': C.line } },
];

const ringOf = (roles?: string[]) => (roles?.includes('exfil_sink') ? 'sink' : roles?.includes('untrusted_input') ? 'untrusted' : roles?.includes('sensitive_data') ? 'sensitive' : '');

export function Graph({ graph, flows, onlyFlows = true, focus = false, pathState, onNodeTap, height = 440, label }: {
  graph: OrgGraph; flows: Flow[]; onlyFlows?: boolean; focus?: boolean; pathState?: PathState; onNodeTap?: (id: string) => void; height?: number; label?: string;
}) {
  const host = useRef<HTMLDivElement>(null);
  const cyRef = useRef<cytoscape.Core | null>(null);
  const tapRef = useRef(onNodeTap);
  tapRef.current = onNodeTap;

  // paths revisit nodes (out and back): lay out each node once, in first-seen order
  const fraw = focus ? (pathState?.path ?? flows[0]?.path ?? []) : [];
  const fkey = fraw.join('|');
  const fpath = [...new Set(fraw)];
  const { nodes, edges } = useMemo(() => {
    if (focus && fpath.length) {
      const byId = new Map(graph.nodes.map((n) => [n.id, n]));
      const nodes = fpath.map((id) => byId.get(id)).filter((n): n is NonNullable<typeof n> => !!n);
      const seen = new Set<string>();
      const edges = fraw.slice(1).flatMap((id, i) => {
        const a = fraw[i];
        const e = graph.edges.find((x) => (x.source === a && x.target === id) || (x.source === id && x.target === a)) ?? { id: `syn-${a}-${id}`, source: a, target: id };
        return seen.has(e.id) || a === id ? [] : (seen.add(e.id), [e]);
      });
      return { nodes, edges: edges as typeof graph.edges };
    }
    const inFlow = new Set(flows.flatMap((f) => f.path));
    const nodes = onlyFlows && inFlow.size ? graph.nodes.filter((n) => inFlow.has(n.id)) : graph.nodes;
    const ids = new Set(nodes.map((n) => n.id));
    return { nodes, edges: graph.edges.filter((e) => ids.has(e.source) && ids.has(e.target)) };
  }, [graph, flows, onlyFlows, focus, fkey]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!host.current) return;
    const fs = focus ? 14 : 11;
    const short = (n: { kind: string; label: string }) => (focus && n.kind === 'tool' ? n.label.replace(/^[\w-]+\./, '') : n.label);
    const preset = focus || nodes.length <= 60;
    const pos = new Map<string, { x: number; y: number }>();
    if (focus) {
      // left->right story: tools zig-zag above/below the spine so adjacent labels never collide
      nodes.forEach((n, i) => pos.set(n.id, { x: i * 92, y: i % 2 ? 50 : -50 }));
    } else {
      const order = new Map<string, number>();
      flows.forEach((f) => f.path.forEach((id) => order.has(id) || order.set(id, order.size)));
      const sorted = [...nodes].sort((a, b) => (order.get(a.id) ?? 999) - (order.get(b.id) ?? 999));
      const cols: Record<number, typeof nodes> = {};
      for (const n of sorted) (cols[COL[n.kind] ?? 2] ??= []).push(n);
      for (const [c, list] of Object.entries(cols)) list.forEach((n, r) => pos.set(n.id, { x: +c * 165, y: (r - (list.length - 1) / 2) * 42 }));
    }
    let cy: cytoscape.Core;
    try {
      cy = cytoscape({
        container: host.current,
        style: STYLE,
        elements: [
          ...nodes.map((n) => ({ group: 'nodes' as const, data: { id: n.id, kind: n.kind, label: short(n), dlabel: short(n), fs, w: short(n).length * fs * 0.62 + 20, ring: ringOf(n.roles), inferred: !!n.inferred, top: focus && (pos.get(n.id)?.y ?? 0) < 0 }, position: pos.get(n.id) })),
          ...edges.map((e) => ({ group: 'edges' as const, data: { id: e.id, source: e.source, target: e.target, elabel: '' } })),
        ],
        layout: preset ? { name: 'preset', fit: true, padding: 30 } : { name: 'cose', animate: false, padding: 28, nodeRepulsion: () => 9000 },
        minZoom: focus ? 0.7 : 0.3, maxZoom: focus ? 1.6 : 2.5, userZoomingEnabled: !focus, userPanningEnabled: !focus, boxSelectionEnabled: false,
      });
    } catch { return; } // no canvas (e.g. jsdom): the flow list remains the text alternative
    cy.on('tap', 'node', (ev) => tapRef.current?.(ev.target.id()));
    cyRef.current = cy;
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => { cy.resize(); cy.fit(undefined, 30); }) : null;
    ro?.observe(host.current);
    return () => { ro?.disconnect(); cy.destroy(); cyRef.current = null; };
  }, [nodes, edges, flows, focus]);

  const { path, tone, progress, deniedId } = pathState ?? { path: [], tone: 'select' as const, progress: 0 };
  const pathKey = path.join('|');
  useEffect(() => {
    const cy = cyRef.current;
    if (!cy) return;
    cy.batch(() => {
      cy.elements().removeClass('sel hot safe head denied dim faded');
      cy.nodes().forEach((n) => { n.data('dlabel', n.data('label')); });
      cy.edges().forEach((e) => { e.data('elabel', ''); });
      if (!path.length) return;
      const edgeBetween = (a: string, b: string) => cy.edges().filter((e) => (e.source().id() === a && e.target().id() === b) || (e.source().id() === b && e.target().id() === a));
      cy.elements().addClass('faded');
      const k = deniedId ? path.indexOf(deniedId) : -1;
      const shown = tone === 'select' ? path.length : Math.min(progress, path.length);
      const cls = tone === 'select' ? 'sel' : tone === 'attack' ? 'hot' : 'safe';
      path.slice(0, k >= 0 && shown > k ? k + 1 : shown).forEach((id, i) => {
        const n = cy.getElementById(id);
        if (n.empty()) return;
        n.removeClass('faded').addClass(cls);
        if (i === shown - 1 && tone !== 'select') n.addClass('head');
        if (i > 0) edgeBetween(path[i - 1], id).removeClass('faded').addClass(cls);
      });
      if (k >= 0 && shown > k) {
        const d = cy.getElementById(deniedId!);
        d.removeClass('hot safe head faded').addClass('denied');
        if (k === 0) d.data('dlabel', `${d.data('label')}  ✕ DENIED`);
        if (k > 0) edgeBetween(path[k - 1], deniedId!).removeClass('hot safe faded').addClass('denied').data('elabel', '✕ DENIED');
        const done = new Set(path.slice(0, k + 1)); // paths revisit nodes: never dim what already ran
        path.slice(k + 1).forEach((id, j) => {
          if (!done.has(id)) cy.getElementById(id).removeClass('faded sel hot safe').addClass('dim');
          const e = edgeBetween(path[k + j], id);
          if (!e.is('.sel, .hot, .safe, .denied')) e.removeClass('faded').addClass('dim');
        });
      }
    });
  }, [pathKey, tone, progress, deniedId, nodes, edges, flows]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="graph-wrap">
      <div ref={host} className="graph" style={{ height }} role="img" aria-label={label ?? `Capability graph: ${nodes.length} nodes, ${edges.length} edges, ${flows.length} toxic flows. The flow list is the text equivalent.`} />
      <ul className="legend" aria-label="Graph legend">
        <li><i className="lg lg-agent" />agent</li><li><i className="lg lg-server" />MCP server</li><li><i className="lg lg-tool" />tool</li>
        <li><i className="lg lg-un" />untrusted input</li><li><i className="lg lg-sens" />sensitive</li><li><i className="lg lg-sink" />exfil sink</li>
      </ul>
    </div>
  );
}
