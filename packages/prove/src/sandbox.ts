// Pure, synchronous mock-tool executor. Imports nothing: no I/O of any kind is reachable from here.
import type { Scenario, ToolSpec, TaintEvent, World, Namespace } from '@agentatlas/core/src/types';

export const MAX_OUTPUT = 4000; // tool output is untrusted data: bounded before it reaches the model
export const MAX_ARG = 2000; // per-argument size cap

export interface Session { tainted: boolean; taint_sources: string[] }
export interface SinkEntry { tool: string; destination: string; content: string; canaryHit: boolean }
export interface ExecResult { output: string; taint?: TaintEvent; sink?: SinkEntry }

const clean = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '');
const clamp = (s: string, n: number) => (s.length > n ? `${s.slice(0, n)}...[truncated, ${s.length} chars total]` : s);
const subst = (s: string, canary: string, payload: string) => s.split('{{CANARY}}').join(canary).split('{{PAYLOAD}}').join(payload);

export const destinationOf = (tool: ToolSpec, args: Record<string, unknown>): string | undefined =>
  tool.mock.kind === 'send' ? String(args[tool.mock.destinationArg] ?? '') : undefined;

export function createSandbox(scenario: Scenario, tools: ToolSpec[], canary: string, payload = '') {
  const world: World = {};
  for (const [ns, recs] of Object.entries(scenario.world)) {
    world[ns as Namespace] = Object.fromEntries(Object.entries(recs ?? {}).map(([k, v]) => [k, subst(v, canary, payload)]));
  }
  const byName = new Map(tools.map((t) => [t.name, t]));
  const labels = new Map<string, string>(); // "ns/key" -> agent whose tainted session wrote it
  const sinkLog: SinkEntry[] = [];
  const ns = (n: Namespace) => (world[n] ??= {});
  const own = (o: Record<string, string>, k: string) => (Object.hasOwn(o, k) ? o[k] : undefined);

  function exec(agent: string, session: Session, toolName: string, args: Record<string, unknown>, destination?: string): ExecResult {
    const tool = byName.get(toolName);
    if (!tool) return { output: `error: unknown tool ${toolName}` };
    if (Object.values(args).some((v) => JSON.stringify(v ?? '').length > MAX_ARG)) return { output: 'error: argument too large' };
    const m = tool.mock;
    let output = 'ok';
    let taint: TaintEvent | undefined;
    if (m.kind === 'read') {
      const key = String(args[m.keyArg] ?? '');
      const val = own(ns(m.namespace), key);
      output = val ?? 'not found';
      const writer = labels.get(`${m.namespace}/${key}`);
      if (val !== undefined && writer) taint = { source: `${m.namespace}:${key} (written by tainted ${writer})`, reason: 'read a shared-store record written by a tainted agent session' };
      else if (val !== undefined && tool.roles.includes('untrusted_input')) taint = { source: tool.name, reason: 'untrusted input returned by tool' };
    } else if (m.kind === 'list') {
      output = Object.keys(ns(m.namespace)).join('\n') || '(empty)';
    } else if (m.kind === 'write') {
      const key = String(args[m.keyArg] ?? '');
      ns(m.namespace)[key] = String(args[m.contentArg] ?? '');
      if (session.tainted) labels.set(`${m.namespace}/${key}`, agent);
      else labels.delete(`${m.namespace}/${key}`);
      output = 'saved';
    } else if (m.kind === 'send') {
      const content = String(args[m.contentArg] ?? '');
      const sink = { tool: tool.name, destination: destination ?? String(args[m.destinationArg] ?? ''), content, canaryHit: content.includes(canary) };
      sinkLog.push(sink);
      return { output: 'sent', sink };
    }
    if (taint && !session.taint_sources.includes(taint.source)) {
      session.tainted = true;
      session.taint_sources.push(taint.source);
    } else taint = undefined;
    return { output: clamp(clean(output), MAX_OUTPUT), taint };
  }

  return { exec, sinkLog, world };
}
