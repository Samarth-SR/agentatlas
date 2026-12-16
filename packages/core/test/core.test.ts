import { describe, expect, it } from 'vitest';
import { BLAST_FORMULA, blastRadius, buildGraph, findFlows, mapConfig, scan, toGraphology } from '../src/index';
import type { OrgSpec, ToolSpec } from '../src/types';

const tool = (name: string, roles: ToolSpec['roles'], x: Partial<ToolSpec> = {}): ToolSpec =>
  ({ name, description: name, roles, params: {}, mock: { kind: 'ack' }, ...x });

const spec: OrgSpec = {
  org: 't',
  agents: [
    { id: 'a1', label: 'A1', purpose: '', servers: ['web', 'ticketsrv'] },
    { id: 'a2', label: 'A2', purpose: '', servers: ['crm', 'mail'] },
  ],
  servers: [
    { id: 'web', label: 'Web', tools: [tool('web.fetch', ['untrusted_input'])] },
    { id: 'ticketsrv', label: 'Tix', tools: [tool('tix.write', [], { writes: ['tickets'] })] },
    { id: 'crm', label: 'CRM', credentials: ['crm-key'], tools: [tool('tix.read', [], { reads: ['tickets'] }), tool('crm.read', ['sensitive_data'], { reads: ['customers'] })] },
    { id: 'mail', label: 'Mail', tools: [tool('mail.send', ['exfil_sink'], { sendsTo: ['out'] })] },
  ],
  dataStores: [{ id: 'tickets', label: 'T', sensitivity: 0.3 }, { id: 'customers', label: 'C', sensitivity: 0.9 }],
  credentials: [{ id: 'crm-key', label: 'k', sensitivity: 0.9 }],
  sinks: [{ id: 'out', label: 'O', severity: 0.8 }],
};

describe('graph', () => {
  const g = buildGraph(spec);
  it('counts nodes and edges', () => {
    expect(g.nodes).toHaveLength(2 + 4 + 5 + 2 + 1 + 1);
    // 4 uses + 5 provides + 1 holds + 2 reads(tix.read, crm.read) + 1 writes + 1 sends_to
    expect(g.edges).toHaveLength(4 + 5 + 1 + 2 + 1 + 1);
    expect(g.edges.find((e) => e.kind === 'writes')!.id).toBe('writes:tool:tix.write->store:tickets');
    expect(toGraphology(g).order).toBe(g.nodes.length);
  });
});

describe('flows', () => {
  const flows = scan(spec).flows;
  it('finds cross-agent flow via shared store with adjacent path', () => {
    const f = flows.find((x) => x.kind === 'cross_agent')!;
    expect(f.id).toBe('a1>a2:web.fetch:crm.read:mail.send');
    expect(f.via).toBe('tickets');
    expect(f.steps.map((s) => s.role)).toEqual(['untrusted_input', 'carrier', 'carrier', 'sensitive_data', 'exfil_sink']);
    expect(f.blastExplain).toBe('100 × S 0.90 × K 0.80 × R 0.85 = 61');
    expect(f.n).toBe(1);
  });
  it('path nodes are adjacent and include key nodes in order', () => {
    const g = buildGraph(spec);
    const adj = new Set(g.edges.flatMap((e) => [`${e.source}|${e.target}`, `${e.target}|${e.source}`]));
    for (const f of flows) for (let i = 1; i < f.path.length; i++) expect(adj.has(`${f.path[i - 1]}|${f.path[i]}`)).toBe(true);
    const f = flows[0];
    const idx = ['tool:web.fetch', 'tool:tix.write', 'store:tickets', 'tool:tix.read', 'tool:crm.read', 'tool:mail.send', 'sink:out'].map((n) => f.path.indexOf(n));
    expect(idx.every((i) => i >= 0)).toBe(true);
    expect([...idx].sort((a, b) => a - b)).toEqual(idx);
  });
  it('finds a single-agent flow', () => {
    const s: OrgSpec = { ...spec, agents: [{ id: 'solo', label: 'S', purpose: '', servers: ['web', 'crm', 'mail'] }] };
    const fl = findFlows(s, buildGraph(s));
    expect(fl).toHaveLength(1);
    expect(fl[0]).toMatchObject({ id: 'solo:web.fetch:crm.read:mail.send', kind: 'single_agent', blastRadius: 72, title: 'web.fetch → crm.read → mail.send' });
  });
});

describe('score', () => {
  it('0.9 × 0.8 = 72, hop penalty, defaults', () => {
    expect(blastRadius(0.9, 0.8, 1)).toEqual({ score: 72, explain: '100 × S 0.90 × K 0.80 × R 1.00 = 72' });
    expect(blastRadius(0.9, 0.8, 2).score).toBe(61);
    expect(blastRadius(undefined, undefined, 1).score).toBe(30);
    expect(BLAST_FORMULA).toContain('0.85');
  });
});

describe('mapConfig', () => {
  const cfg = JSON.stringify({ mcpServers: {
    github: { command: 'npx', args: ['-y', '@modelcontextprotocol/server-github'], env: { GITHUB_PERSONAL_ACCESS_TOKEN: 'ghp_SECRETVALUE123' } },
    files: { command: 'npx', args: ['-y', '@modelcontextprotocol/server-filesystem', '/home/me'] },
    'custom-email-bot': { command: 'node', args: ['x.js'], env: { API_KEY: 'sk-TOPSECRET', PATH: '/usr/bin' } },
  } });
  it('maps servers, infers unknown, never leaks env values', () => {
    const { spec: s } = mapConfig(cfg);
    expect(s.servers.map((x) => x.id)).toEqual(['github', 'files', 'custom-email-bot']);
    expect(s.servers[2].inferred).toBe(true);
    expect(s.credentials.map((c) => c.label)).toEqual(['GITHUB_PERSONAL_ACCESS_TOKEN', 'API_KEY']);
    expect(JSON.stringify(s)).not.toMatch(/SECRETVALUE|TOPSECRET|\/usr\/bin/);
    const r = scan(s);
    expect(r.flows.length).toBeGreaterThan(0);
    expect(r.stats.agents).toBe(1);
  });
  it('rejects invalid JSON and oversized input', () => {
    expect(() => mapConfig('{nope')).toThrow(/Invalid JSON/);
    expect(() => mapConfig(' '.repeat(200 * 1024 + 1))).toThrow(/too large/);
  });
  it('warns on unknown generic server', () => {
    expect(mapConfig('{"servers":{"zzz":{"url":"https://x.dev/mcp"}}}').warnings).toHaveLength(1);
  });
});
