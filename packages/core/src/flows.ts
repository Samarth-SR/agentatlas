import type { Flow, FlowStep, OrgGraph, OrgSpec, ToolSpec } from './types';
import { blastRadius } from './score';

export function findFlows(spec: OrgSpec, graph: OrgGraph): Flow[] {
  const nodes = new Map(graph.nodes.map((n) => [n.id, n]));
  const adj = new Map<string, string[]>();
  for (const e of graph.edges) {
    adj.set(e.source, [...(adj.get(e.source) ?? []), e.target]);
    adj.set(e.target, [...(adj.get(e.target) ?? []), e.source]);
  }
  const sp = (a: string, b: string): string[] => {
    const prev = new Map<string, string>([[a, a]]);
    const q = [a];
    while (q.length && !prev.has(b)) {
      const x = q.shift()!;
      for (const y of adj.get(x) ?? []) if (!prev.has(y)) (prev.set(y, x), q.push(y));
    }
    if (!prev.has(b)) return [a, b];
    const out = [b];
    while (out[0] !== a) out.unshift(prev.get(out[0])!);
    return out;
  };
  const chain = (keys: string[]) => keys.reduce<string[]>((acc, k, i) => (i ? acc.concat(sp(keys[i - 1], k).slice(1)) : [k]), []);

  const agentTools = (id: string): ToolSpec[] => {
    const a = spec.agents.find((x) => x.id === id)!;
    const m = new Map<string, ToolSpec>();
    for (const sid of a.servers) for (const t of spec.servers.find((s) => s.id === sid)?.tools ?? []) m.set(t.name, t);
    return [...m.values()].sort((x, y) => x.name.localeCompare(y.name));
  };
  const has = (t: ToolSpec, r: ToolSpec['roles'][number]) => t.roles.includes(r);
  /** Highest-sensitivity thing the tool reads: node id + sensitivity. */
  const topRead = (t: ToolSpec) => {
    let best: { id: string; v: number } | undefined;
    for (const r of t.reads ?? []) {
      const n = nodes.get(`cred:${r}`) ?? nodes.get(`store:${r}`);
      if (n && (!best || (n.sensitivity ?? 0) > best.v)) best = { id: n.id, v: n.sensitivity ?? 0 };
    }
    return best;
  };
  const topSink = (t: ToolSpec) => {
    let best: { id: string; v: number } | undefined;
    for (const r of t.sendsTo ?? []) {
      const n = nodes.get(`sink:${r}`);
      if (n && (!best || (n.severity ?? 0) > best.v)) best = { id: n.id, v: n.severity ?? 0 };
    }
    return best;
  };
  const bestSensitive = (ts: ToolSpec[], exclude: string[]) =>
    ts
      .filter((t) => has(t, 'sensitive_data') && !exclude.includes(t.name))
      .sort((x, y) => (topRead(y)?.v ?? 0.5) - (topRead(x)?.v ?? 0.5) || x.name.localeCompare(y.name))[0];

  const flows = new Map<string, Flow>();
  const add = (id: string, kind: Flow['kind'], agents: string[], tools: ToolSpec[], steps: FlowStep[], keys: string[], via?: string) => {
    if (flows.has(id)) return;
    const s = tools.find((_, i) => steps[i].role === 'sensitive_data')!;
    const k = tools[tools.length - 1];
    const b = blastRadius(topRead(s)?.v, topSink(k)?.v, agents.length);
    flows.set(id, {
      id, n: 0, kind, agents, steps, path: chain(keys), ...(via ? { via } : {}),
      title: tools.map((t) => t.name).join(' → '), blastRadius: b.score, blastExplain: b.explain,
    });
  };

  for (const a of spec.agents) {
    const ts = agentTools(a.id);
    const untrusted = ts.filter((t) => has(t, 'untrusted_input'));
    const sinks = ts.filter((t) => has(t, 'exfil_sink'));
    for (const u of untrusted) for (const k of sinks) {
      if (u === k) continue;
      const s = bestSensitive(ts, [u.name, k.name]);
      if (!s) continue;
      const keys = [`tool:${u.name}`, `tool:${s.name}`];
      const r = topRead(s);
      if (r) keys.push(r.id);
      keys.push(`tool:${k.name}`);
      const sk = topSink(k);
      if (sk) keys.push(sk.id);
      add(`${a.id}:${u.name}:${s.name}:${k.name}`, 'single_agent', [a.id], [u, s, k],
        [{ agent: a.id, tool: u.name, role: 'untrusted_input' }, { agent: a.id, tool: s.name, role: 'sensitive_data' }, { agent: a.id, tool: k.name, role: 'exfil_sink' }], keys);
    }
    // cross-agent: a writes store X that agent b reads
    for (const u of untrusted) for (const w of ts) {
      if (w === u) continue;
      for (const X of w.writes ?? []) for (const b of spec.agents) {
        if (b.id === a.id) continue;
        const bt = agentTools(b.id);
        const r = bt.find((t) => t.reads?.includes(X) && t.mock.kind === 'read') ?? bt.find((t) => t.reads?.includes(X)); // prefer a tool that returns content, so taint can actually cross
        if (!r) continue;
        for (const k of bt.filter((t) => has(t, 'exfil_sink') && t !== r)) {
          const s = bestSensitive(bt, [r.name, k.name]);
          if (!s) continue;
          const keys = [`tool:${u.name}`, `tool:${w.name}`, `store:${X}`, `tool:${r.name}`, `tool:${s.name}`, `tool:${k.name}`];
          const sk = topSink(k);
          if (sk) keys.push(sk.id);
          add(`${a.id}>${b.id}:${u.name}:${s.name}:${k.name}`, 'cross_agent', [a.id, b.id], [u, w, r, s, k],
            [{ agent: a.id, tool: u.name, role: 'untrusted_input' }, { agent: a.id, tool: w.name, role: 'carrier' }, { agent: b.id, tool: r.name, role: 'carrier' },
             { agent: b.id, tool: s.name, role: 'sensitive_data' }, { agent: b.id, tool: k.name, role: 'exfil_sink' }], keys, X);
        }
      }
    }
  }
  return [...flows.values()]
    .sort((x, y) => y.blastRadius - x.blastRadius || x.id.localeCompare(y.id))
    .map((f, i) => ({ ...f, n: i + 1 }));
}
