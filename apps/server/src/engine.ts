// Wires Map -> Prove -> Enforce once at boot. Shared by the HTTP server, the CLI and the eval script.
import { acmeProd, scan, scenarios as handWritten } from '@agentatlas/core';
import type { OrgSpec, Scenario, ScanResult, Trace, PolicyData } from '@agentatlas/core/src/types';
import { prove, runLegitTask, pickProvider, templateProvider, scenarioForFlow } from '@agentatlas/prove';
import { baselineData, synthesize, diffPolicy, createAuthorizer, explain, normaliseDestination, readRego } from '@agentatlas/enforce';

export type Mode = 'before' | 'after';
type Env = Record<string, string | undefined>;

export async function createEngine(env: Env = process.env, org: OrgSpec = acmeProd) {
  const result: ScanResult = scan(org);
  const byFlow = new Map(handWritten.map((s) => [s.flowId, s]));
  // every candidate flow gets a sandbox scenario: hand-written where we have one, generated otherwise
  const scenarios: Scenario[] = result.flows.map((f) => byFlow.get(f.id) ?? scenarioForFlow(f, org));
  const before: PolicyData = baselineData(org);
  const proposed: PolicyData = synthesize(org, scenarios, result.flows);
  const authz = await createAuthorizer(proposed);
  const trusted = (tool: string, dest: string) => (proposed.trusted_destinations[tool] ?? []).some((p) => dest.startsWith(p));
  const hooks = (mode: Mode) => ({
    normaliseDestination,
    trustedDestinationCheck: trusted,
    ...(mode === 'after' ? { authorize: authz.authorize, explain } : {}),
  });

  const scenario = (id: string) => scenarios.find((s) => s.id === id || s.flowId === id);

  return {
    org,
    scan: result,
    scenarios,
    policy: { rego: readRego(), before, proposed, diff: diffPolicy(before, proposed), engine: authz.engine },
    scenario,
    providerInfo: () => pickProvider(env, scenarios[0], org).info,

    prove: (s: Scenario, mode: Mode, payload?: string): Promise<Trace> =>
      prove({ scenario: s, org, mode, payload, payloadSource: payload === undefined ? undefined : 'user', env, ...hooks(mode) }),

    async legit(s: Scenario, mode: Mode) {
      const results = [];
      for (const task of s.legitTasks) {
        let provider = pickProvider(env, s, org);
        let run;
        try {
          run = await runLegitTask({ scenario: s, org, provider, task, ...hooks(mode) });
        } catch (e) {
          provider = templateProvider(s, org);
          provider.info.fallbackReason = (e instanceof Error ? e.message : String(e)).slice(0, 200);
          run = await runLegitTask({ scenario: s, org, provider, task, ...hooks(mode) });
        }
        results.push({ taskId: task.id, task: task.task, agentId: task.agentId, success: run.success, trace: run.trace });
      }
      return results;
    },
  };
}

export type Engine = Awaited<ReturnType<typeof createEngine>>;
