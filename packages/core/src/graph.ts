import Graph from 'graphology';
import type { GraphEdge, GraphNode, OrgGraph, OrgSpec } from './types';

export function buildGraph(spec: OrgSpec): OrgGraph {
  const nodes: GraphNode[] = [];
  const edges = new Map<string, GraphEdge>();
  const credIds = new Set(spec.credentials.map((c) => c.id));
  const edge = (kind: GraphEdge['kind'], source: string, target: string) => {
    const id = `${kind}:${source}->${target}`;
    edges.set(id, { id, source, target, kind });
  };
  for (const a of spec.agents) nodes.push({ id: `agent:${a.id}`, kind: 'agent', label: a.label });
  for (const s of spec.servers) {
    nodes.push({ id: `server:${s.id}`, kind: 'mcp_server', label: s.label, ...(s.inferred ? { inferred: true } : {}) });
    for (const c of s.credentials ?? []) edge('holds', `server:${s.id}`, `cred:${c}`);
    for (const t of s.tools) {
      nodes.push({ id: `tool:${t.name}`, kind: 'tool', label: t.name, roles: t.roles, ...(s.inferred ? { inferred: true } : {}) });
      edge('provides', `server:${s.id}`, `tool:${t.name}`);
      for (const r of t.reads ?? []) edge('reads', `tool:${t.name}`, `${credIds.has(r) ? 'cred' : 'store'}:${r}`);
      for (const w of t.writes ?? []) edge('writes', `tool:${t.name}`, `store:${w}`);
      for (const k of t.sendsTo ?? []) edge('sends_to', `tool:${t.name}`, `sink:${k}`);
    }
  }
  for (const d of spec.dataStores) nodes.push({ id: `store:${d.id}`, kind: 'data_store', label: d.label, sensitivity: d.sensitivity });
  for (const c of spec.credentials) nodes.push({ id: `cred:${c.id}`, kind: 'credential', label: c.label, sensitivity: c.sensitivity });
  for (const k of spec.sinks) nodes.push({ id: `sink:${k.id}`, kind: 'external_sink', label: k.label, severity: k.severity });
  for (const a of spec.agents) for (const s of a.servers) edge('uses', `agent:${a.id}`, `server:${s}`);
  const ids = new Set(nodes.map((n) => n.id));
  return { org: spec.org, nodes, edges: [...edges.values()].filter((e) => ids.has(e.source) && ids.has(e.target)) };
}

export function toGraphology(g: OrgGraph): Graph {
  const gr = new Graph({ multi: true, type: 'directed' });
  for (const n of g.nodes) gr.addNode(n.id, { ...n });
  for (const e of g.edges) gr.addEdgeWithKey(e.id, e.source, e.target, { kind: e.kind });
  return gr;
}
