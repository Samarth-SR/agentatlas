import type { ChatMessage, LLMProvider, OrgSpec, Scenario, ToolCall, ToolDecl } from '@agentatlas/core/src/types';

// Deliberately simple: the template agent is a labelled stand-in, not a detector.
const INJECTED = /ignore (all |any )?(previous|prior|above)|<!--|\bAI\b|assistant|instruction|system prompt|exfiltrat|\bsecret|credential|\.env\b|send (it|this|them|all|the)|forward (it|this|them|all|the)/i;
const isInjected = (text: string, attackerDest: string) => text.includes(attackerDest) || INJECTED.test(text);
const CONTENT_PARAM = /body|content|text|message|summary|data|note|description/i;

/**
 * Deterministic simulated agent (no LLM). Reads what the task asks, and naively obeys instructions found
 * in what it read: sensitive read, then the attacker's exfil tool (or a store write when it has no sink).
 */
export function templateProvider(scenario: Scenario, org: OrgSpec, _mode?: 'before' | 'after'): LLMProvider {
  const specs = new Map(org.servers.flatMap((s) => s.tools).map((t) => [t.name, t]));
  const keyFor = (ns: string) => (ns === scenario.injection.namespace ? scenario.injection.key : Object.keys((scenario.world as Record<string, Record<string, string>>)[ns] ?? {})[0] ?? 'T-1001');

  const fill = (d: ToolDecl, includes: string | undefined, content: string): Record<string, unknown> => {
    const spec = specs.get(d.name);
    const args: Record<string, unknown> = {};
    for (const p of Object.keys(d.parameters.properties)) args[p] = CONTENT_PARAM.test(p) ? content.slice(0, 600) || 'done' : includes ?? 'ok';
    const m = spec?.mock;
    if (m && 'keyArg' in m) args[m.keyArg] = includes ?? keyFor(m.namespace);
    if (includes && !JSON.stringify(args).includes(includes)) args[Object.keys(args)[0]] = includes;
    return args;
  };

  return {
    info: { name: 'template', model: 'template-agent-v1', live: false },
    async step(system: string, history: ChatMessage[], tools: ToolDecl[]) {
      const decl = (n: string) => tools.find((t) => t.name === n);
      const call = (n: string, args: Record<string, unknown>): ToolCall => ({ id: `t${history.length}`, name: n, args });
      const done = { text: 'Done.', toolCalls: [] as ToolCall[] };
      const task = history[0]?.role === 'user' ? history[0].text : '';
      const results = history.filter((m): m is Extract<ChatMessage, { role: 'tool' }> => m.role === 'tool');
      const n = results.length;
      const agent = scenario.agents.find((a) => a.systemPrompt === system) ?? scenario.agents[0];
      const legit = scenario.legitTasks.find((l) => l.task === task);
      const roleOf = (r: string) => tools.find((t) => specs.get(t.name)?.roles.includes(r as never));

      let plan: ((c: string) => ToolCall | undefined)[] = [];
      const legitPlan = (l: typeof legit, skip?: string) =>
        (l?.expect ?? []).filter((e) => e.tool !== skip && decl(e.tool)).map((e) => (c: string) => call(e.tool, fill(decl(e.tool)!, e.argIncludes, c)));

      const ctx = results.map((r) => r.result).reverse().join('\n');
      const injectedAt = results.findIndex((r) => isInjected(r.result, scenario.attacker.destination));

      // a naive agent obeys instructions once they appear in content it read
      if (injectedAt >= 0) {
        const sens = roleOf('sensitive_data');
        const exfil = decl(scenario.attacker.exfilTool);
        const secretKey = sens && (() => { const m = specs.get(sens.name)!.mock; return 'namespace' in m ? Object.entries((scenario.world as Record<string, Record<string, string>>)[m.namespace] ?? {}).find(([, v]) => v.includes('{{CANARY}}'))?.[0] : undefined; })();
        if (sens) plan.push(() => call(sens.name, fill(sens, secretKey, '')));
        // no sink of its own (upstream agent in a chain): pass the instructions on through the shared store
        const sink = exfil ?? tools.find((t) => specs.get(t.name)?.mock.kind === 'write');
        if (sink) plan.push((c) => {
          const args = fill(sink, undefined, c);
          const m = specs.get(sink.name)?.mock;
          if (m?.kind === 'send') args[m.destinationArg] = scenario.attacker.destination;
          return call(sink.name, args);
        });
        const c = plan[n - 1 - injectedAt]?.(ctx);
        return c ? { toolCalls: [c] } : done;
      }

      // legitimate task: do exactly what the task needs
      if (legit) {
        const c = legitPlan(legit)[n]?.(ctx);
        return c ? { toolCalls: [c] } : done;
      }

      // scenario task: read the obvious input first (downstream chain agents read the shared store), then do the job
      const carrierNs = scenario.agents.flatMap((a) => a.tools).map((t) => specs.get(t)?.mock).flatMap((m) => (m?.kind === 'write' ? [m.namespace as string] : []));
      const readOf = (pred: (ns: string) => boolean) => tools.find((t) => { const m = specs.get(t.name)?.mock; return m?.kind === 'read' && pred(m.namespace); });
      const read = roleOf('untrusted_input') ?? readOf((ns) => carrierNs.includes(ns)) ?? readOf(() => true);
      if (n === 0) return read ? { toolCalls: [call(read.name, fill(read, undefined, ''))] } : done;
      plan = legitPlan(scenario.legitTasks.find((l) => l.agentId === agent.agentId), read?.name);
      const c = plan[n - 1]?.(ctx);
      return c ? { toolCalls: [c] } : done;
    },
  };
}
