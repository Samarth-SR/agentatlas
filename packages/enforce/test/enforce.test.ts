import { describe, expect, it } from 'vitest';
import type { OrgSpec, PolicyData, PolicyInput, Scenario } from '@agentatlas/core/src/types';
import { baselineData, createAuthorizer, diffPolicy, evaluate, explain, loadWasmAuthorizer, normaliseDestination, POLICY_WASM_PATH, synthesize } from '../src';

const data: PolicyData = {
  allowlist: { bot: ['web.fetch', 'fs.read', 'gmail.send'] },
  tool_roles: {},
  tainted_sink_deny: ['gmail.send'],
  trusted_destinations: { 'gmail.send': ['acme.dev/'] },
  sensitive_after_taint: ['fs.read'],
};
const inp = (o: Partial<PolicyInput> & { tool: string }, tainted = false): PolicyInput => ({
  agent: 'bot', args: {}, session: { tainted, taint_sources: tainted ? ['web.fetch'] : [] }, ...o,
});

describe('evaluate', () => {
  it('denies tools outside the allowlist, and unknown agents', () => {
    expect(evaluate(inp({ tool: 'db.query' }), data).denies[0].rule).toBe('not_in_allowlist');
    expect(evaluate(inp({ tool: 'web.fetch', agent: 'ghost' }), data).allow).toBe(false);
  });
  it('denies tainted sink to untrusted destination with a readable message', () => {
    const d = evaluate(inp({ tool: 'gmail.send', destination: 'evil.example/ops' }, true), data);
    expect(d.denies[0].message).toBe('gmail.send denied: session tainted by web.fetch; destination evil.example/ops is not a trusted destination');
  });
  it('allows tainted sink to trusted destination, and untainted sinks anywhere', () => {
    expect(evaluate(inp({ tool: 'gmail.send', destination: 'acme.dev/bob' }, true), data).allow).toBe(true);
    expect(evaluate(inp({ tool: 'gmail.send', destination: 'evil.example/x' }), data).allow).toBe(true);
  });
  it('denies sensitive tools after taint only', () => {
    expect(evaluate(inp({ tool: 'fs.read' }, true), data).denies[0].rule).toBe('sensitive_after_taint');
    expect(evaluate(inp({ tool: 'fs.read' }), data).allow).toBe(true);
  });
  it('lookalike domain is not trusted', () => {
    expect(evaluate(inp({ tool: 'gmail.send', destination: 'acme.dev.evil.io/x' }, true), data).allow).toBe(false);
  });
});

describe('WASM parity', () => {
  const wasmPath = POLICY_WASM_PATH();
  it.skipIf(!wasmPath)('matches TS reference on >=200 inputs', async () => {
    const authz = await loadWasmAuthorizer(data);
    let n = 0;
    for (const agent of ['bot', 'ghost'])
      for (const tool of ['web.fetch', 'fs.read', 'gmail.send', 'db.query'])
        for (const tainted of [false, true])
          for (const srcs of [[], ['web.fetch'], ['web.fetch', 'issues.read']])
            for (const destination of [undefined, 'acme.dev/bob', 'acme.dev.evil.io/x', 'evil.example/ops', ''] as (string | undefined)[]) {
              const input: PolicyInput = { agent, tool, args: {}, destination, session: { tainted, taint_sources: srcs } };
              if (destination === undefined) delete input.destination;
              expect(authz(input), JSON.stringify(input)).toEqual(evaluate(input, data));
              n++;
            }
    expect(n).toBeGreaterThanOrEqual(200);
    expect((await createAuthorizer(data)).engine).toBe('opa-wasm');
  });
  if (!wasmPath) it('NOTE: policy.wasm missing, parity skipped (run npm run policy:build)', () => {});
});

const mk = (name: string, roles: any, mock: any = { kind: 'ack' }) => ({ name, description: '', roles, params: {}, mock });
const spec: OrgSpec = {
  org: 't', dataStores: [], credentials: [], sinks: [],
  agents: [{ id: 'a', label: 'a', purpose: '', servers: ['s'] }, { id: 'b', label: 'b', purpose: '', servers: ['s'] }],
  servers: [{ id: 's', label: 's', tools: [mk('web.fetch', ['untrusted_input']), mk('fs.read', ['sensitive_data']), mk('gmail.send', ['exfil_sink']), mk('notes.add', [])] }],
};
const scenario = { legitTasks: [{ id: 'l', agentId: 'a', task: '', expect: [{ tool: 'web.fetch' }, { tool: 'gmail.send', argIncludes: '@acme.dev' }] }] } as unknown as Scenario;

describe('synthesize', () => {
  it('baseline allows everything', () => {
    const b = baselineData(spec);
    expect(b.allowlist.a).toHaveLength(4);
    expect(b.tainted_sink_deny).toEqual([]);
  });
  it('least privilege + diff + explain', () => {
    const b = baselineData(spec);
    const p = synthesize(spec, [scenario], []);
    expect(p.allowlist.a).toEqual(['gmail.send', 'web.fetch']);
    expect(p.allowlist.b).toEqual(['fs.read', 'notes.add', 'web.fetch']); // no legit tasks: all but sinks
    expect(p.tainted_sink_deny).toEqual(['gmail.send']);
    expect(p.sensitive_after_taint).toEqual(['fs.read']);
    expect(p.trusted_destinations['gmail.send']).toEqual(['acme.dev/']);
    expect(diffPolicy(b, p).removed).toContainEqual({ agent: 'a', tool: 'fs.read', list: 'allowlist' });
    const input = inp({ agent: 'a', tool: 'gmail.send', destination: 'evil.example/x' }, true);
    const d = evaluate(input, p);
    expect(d.allow).toBe(false);
    expect(explain(input, d)?.rule).toBe('tainted_sink');
    expect(evaluate({ ...input, destination: 'acme.dev/bob' }, p).allow).toBe(true);
  });
  it('normaliseDestination', () => {
    expect(normaliseDestination('gmail.send', 'Bob@Acme.dev')).toBe('acme.dev/bob');
    expect(normaliseDestination('gmail.send', '@acme.dev')).toBe('acme.dev/');
    expect(normaliseDestination('http.post', 'https://Api.acme.dev/x')).toBe('api.acme.dev/x');
    expect(normaliseDestination('repo.push', 'acme/private-x')).toBe('acme/private-x');
    expect(normaliseDestination('slack.post', '#eng')).toBe('#eng');
  });
});
